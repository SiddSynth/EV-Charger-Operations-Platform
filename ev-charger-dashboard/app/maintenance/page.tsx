"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { StatusBadge } from "@/components/GridwatchMarks";
import { TopBar } from "@/components/TopBar";
import {
  DEFAULT_NETWORK_FILTERS,
  useGridwatch,
} from "@/context/GridwatchContext";
import {
  formatAbsoluteTimestamp,
  formatChargerCode,
  formatElapsedDuration,
  formatTicketCode,
  isValidCoordinate,
  normalizeChargerStatus,
  normalizeCityName,
  normalizeOperatorName,
  normalizeStateName,
} from "@/lib/normalization";
import type { MaintenanceTicket, TicketPriority } from "@/lib/types";

const PRIORITY_RANK: Record<string, number> = {
  high: 1,
  medium: 2,
  low: 3,
};

export default function MaintenancePage() {
  const router = useRouter();
  const {
    chargers,
    tickets,
    isInitialLoading,
    isDemoMode,
    createMaintenanceTicket,
    resolveMaintenanceTicket,
    updateChargerStatus,
    setSelectedChargerId,
    setNetworkFilters,
    triggerFitBounds,
  } = useGridwatch();

  const [queueTab, setQueueTab] = useState<"open" | "resolved">("open");
  const [priorityFilter, setPriorityFilter] = useState<string>("All");
  const [stateFilter, setStateFilter] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [ageOrder, setAgeOrder] = useState<"oldest" | "newest">("oldest");
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);

  // Create Ticket native <dialog>
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [formChargerId, setFormChargerId] = useState("");
  const [formIssue, setFormIssue] = useState("");
  const [formPriority, setFormPriority] = useState<TicketPriority>("High");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Confirmation modals & feedback
  const [pendingResolve, setPendingResolve] =
    useState<MaintenanceTicket | null>(null);
  const [pendingSetOnlineChargerId, setPendingSetOnlineChargerId] = useState<
    number | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const dialog = createDialogRef.current;
    if (!dialog) return;
    if (createOpen && !dialog.open) dialog.showModal();
    else if (!createOpen && dialog.open) dialog.close();
  }, [createOpen]);

  const stateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of tickets) {
      if (t.charger) set.add(normalizeStateName(t.charger.state));
    }
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [tickets]);

  const openCount = useMemo(
    () => tickets.filter((t) => (t.status || "").toLowerCase() === "open").length,
    [tickets],
  );
  const highPriorityOpenCount = useMemo(
    () =>
      tickets.filter(
        (t) =>
          (t.status || "").toLowerCase() === "open" &&
          (t.priority || "").toLowerCase() === "high",
      ).length,
    [tickets],
  );
  const resolvedCount = useMemo(
    () =>
      tickets.filter((t) => (t.status || "").toLowerCase() === "resolved")
        .length,
    [tickets],
  );

  const visibleTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tickets.filter((t) => {
      const statusLower = (t.status || "").toLowerCase();
      if (queueTab === "open" && statusLower !== "open") return false;
      if (queueTab === "resolved" && statusLower !== "resolved") return false;

      if (
        priorityFilter !== "All" &&
        (t.priority || "").toLowerCase() !== priorityFilter.toLowerCase()
      ) {
        return false;
      }

      if (stateFilter !== "All") {
        const st = t.charger ? normalizeStateName(t.charger.state) : "Unknown";
        if (st !== stateFilter) return false;
      }

      if (q) {
        const ticketCode = formatTicketCode(t.id).toLowerCase();
        const chargerCode = t.charger
          ? formatChargerCode(t.charger.id).toLowerCase()
          : "";
        const matches =
          ticketCode.includes(q) ||
          chargerCode.includes(q) ||
          (t.issue || "").toLowerCase().includes(q) ||
          (t.charger?.stationName || "").toLowerCase().includes(q) ||
          (t.charger?.city || "").toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      const pa = PRIORITY_RANK[(a.priority || "").toLowerCase()] ?? 99;
      const pb = PRIORITY_RANK[(b.priority || "").toLowerCase()] ?? 99;
      if (pa !== pb) return pa - pb;

      const timeA = Date.parse(a.createdAt) || 0;
      const timeB = Date.parse(b.createdAt) || 0;
      return ageOrder === "oldest" ? timeA - timeB : timeB - timeA;
    });
  }, [tickets, queueTab, priorityFilter, stateFilter, search, ageOrder]);

  const selectedTicket = useMemo(() => {
    if (visibleTickets.length === 0) return null;
    if (selectedTicketId !== null) {
      const match = visibleTickets.find((t) => t.id === selectedTicketId);
      if (match) return match;
    }
    return visibleTickets[0];
  }, [visibleTickets, selectedTicketId]);

  const selectedTicketCharger = useMemo(() => {
    if (!selectedTicket?.charger?.id) return null;
    return (
      chargers.find((c) => c.id === selectedTicket.charger.id) ??
      selectedTicket.charger
    );
  }, [chargers, selectedTicket]);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    const cid = Number(formChargerId);
    if (!Number.isInteger(cid) || cid <= 0) {
      setFormError("Select a valid charger unit.");
      return;
    }
    if (formIssue.trim().length < 3) {
      setFormError("Enter a concise fault description (at least 3 characters).");
      return;
    }

    setFormSubmitting(true);
    const res = await createMaintenanceTicket(cid, formIssue, formPriority);
    setFormSubmitting(false);

    if (!res.ok) {
      setFormError(res.message);
      return;
    }

    setFormChargerId("");
    setFormIssue("");
    setFormPriority("High");
    setCreateOpen(false);
    setQueueTab("open");
    setFeedback({ type: "success", text: res.message });
  }

  async function handleConfirmResolve() {
    if (!pendingResolve) return;
    setConfirmBusy(true);
    const res = await resolveMaintenanceTicket(pendingResolve.id);
    setConfirmBusy(false);
    setPendingResolve(null);
    setFeedback({
      type: res.ok ? "success" : "error",
      text: res.message,
    });
  }

  async function handleConfirmSetOnline() {
    if (!pendingSetOnlineChargerId) return;
    setConfirmBusy(true);
    const res = await updateChargerStatus(pendingSetOnlineChargerId, "Online");
    setConfirmBusy(false);
    setPendingSetOnlineChargerId(null);
    setFeedback({
      type: res.ok ? "success" : "error",
      text: res.message,
    });
  }

  function locateOnMap(chargerId: number) {
    setNetworkFilters(DEFAULT_NETWORK_FILTERS);
    setSelectedChargerId(chargerId);
    triggerFitBounds();
    router.push("/");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
      <TopBar />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6">
        {/* Header & Primary Action */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#D4DFE5] pb-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#152C35] sm:text-3xl">
              Maintenance Response Queue
            </h1>
            <p className="mt-1 text-sm text-[#4A626C]">
              Prioritize open charger faults, inspect unit context, and track
              resolution across the network.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 rounded-md border border-[#D4DFE5] bg-white px-3 py-1.5 text-xs">
              <span>
                <strong className="font-display text-sm text-[#AE7800] tabular-nums">
                  {openCount}
                </strong>{" "}
                Open
              </span>
              <span className="text-[#D4DFE5]">|</span>
              <span>
                <strong className="font-display text-sm text-[#C74242] tabular-nums">
                  {highPriorityOpenCount}
                </strong>{" "}
                High Priority
              </span>
              <span className="text-[#D4DFE5]">|</span>
              <span>
                <strong className="font-display text-sm text-[#007F73] tabular-nums">
                  {resolvedCount}
                </strong>{" "}
                Resolved
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setFormError("");
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FFD43B] px-4 py-2 text-sm font-bold text-[#152C35] transition-colors hover:bg-[#F2C41F]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Ticket
            </button>
          </div>
        </div>

        {isDemoMode && (
          <div className="mt-4 rounded-md border border-[#EBD18D] bg-[#FDF5DF] px-4 py-2.5 text-xs text-[#7D5500]">
            <strong>Demo Sandbox:</strong> Viewing live database tickets.
            Creating or resolving tickets here simulates changes in your browser
            session without altering the shared database.
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between rounded-md border px-4 py-2.5 text-xs font-medium ${
              feedback.type === "success"
                ? "border-[#A7DCD6] bg-[#E5F4F2] text-[#005F56]"
                : "border-[#F0BABA] bg-[#FBEBEB] text-[#9E2B2B]"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Queue Tabs & Filters */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D4DFE5] bg-white p-3">
          <div
            role="tablist"
            aria-label="Ticket queue status"
            className="inline-flex rounded-md border border-[#B8C7D0] bg-[#F2F5F7] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === "open"}
              onClick={() => setQueueTab("open")}
              className={`rounded px-3.5 py-1.5 text-xs font-semibold ${
                queueTab === "open"
                  ? "bg-[#152C35] text-white"
                  : "text-[#4A626C] hover:text-[#152C35]"
              }`}
            >
              Open Queue ({openCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === "resolved"}
              onClick={() => setQueueTab("resolved")}
              className={`rounded px-3.5 py-1.5 text-xs font-semibold ${
                queueTab === "resolved"
                  ? "bg-[#152C35] text-white"
                  : "text-[#4A626C] hover:text-[#152C35]"
              }`}
            >
              Resolved ({resolvedCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4A626C]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search tickets"
                placeholder="Search MT-ID, CH-ID, station, issue..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-[#B8C7D0] bg-[#F2F5F7] py-1.5 pl-8 pr-3 text-xs font-medium text-[#152C35] placeholder:text-[#7A9099]"
              />
            </div>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
            >
              <option value="All">All Priorities</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

            <select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
            >
              {stateOptions.map((st) => (
                <option key={st} value={st}>
                  {st === "All" ? "All Locations" : st}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort age order"
              value={ageOrder}
              onChange={(e) =>
                setAgeOrder(e.target.value as "oldest" | "newest")
              }
              className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
            >
              <option value="oldest">Priority, Oldest First</option>
              <option value="newest">Priority, Newest First</option>
            </select>

            {(search !== "" ||
              priorityFilter !== "All" ||
              stateFilter !== "All") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPriorityFilter("All");
                  setStateFilter("All");
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#B8C7D0] bg-[#F2F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Queue Split Layout: Ticket List + Dedicated Ticket Detail Panel */}
        {isInitialLoading ? (
          <div className="mt-6 rounded-md border border-[#D4DFE5] bg-white p-12 text-center text-sm text-[#4A626C]">
            Loading maintenance queue...
          </div>
        ) : visibleTickets.length === 0 ? (
          <div className="mt-6 rounded-md border border-[#D4DFE5] bg-white p-12 text-center">
            <CheckCircle2
              className="mx-auto h-9 w-9 text-[#007F73]"
              aria-hidden="true"
            />
            <h2 className="mt-3 font-display text-xl font-bold text-[#152C35]">
              {queueTab === "open"
                ? "No open maintenance tickets in this view"
                : "No resolved tickets match your filters"}
            </h2>
            <p className="mt-1 text-sm text-[#4A626C]">
              {queueTab === "open"
                ? "All recorded issues for this filter are resolved."
                : "Try clearing filters or inspect the Open Queue."}
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Queue List */}
            <div className="rounded-md border border-[#D4DFE5] bg-white lg:col-span-7">
              <div className="border-b border-[#E6ECEF] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#4A626C]">
                {queueTab === "open" ? "Open Queue" : "Resolved Tickets"} (
                {visibleTickets.length})
              </div>
              <ul className="divide-y divide-[#E6ECEF]">
                {visibleTickets.map((ticket) => {
                  const isSelected = selectedTicket?.id === ticket.id;
                  const elapsed = formatElapsedDuration(ticket.createdAt);
                  const priorityLower = (ticket.priority || "").toLowerCase();

                  return (
                    <li key={ticket.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedTicketId(ticket.id)}
                        className={`flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F2F5F7] ${
                          isSelected
                            ? "bg-[#FDF5DF]/65 ring-1 ring-inset ring-[#FFD43B]"
                            : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-[#152C35] tabular-nums">
                              {formatTicketCode(ticket.id)}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                priorityLower === "high"
                                  ? "bg-[#FBEBEB] text-[#9E2B2B]"
                                  : priorityLower === "medium"
                                    ? "bg-[#FDF5DF] text-[#7D5500]"
                                    : "bg-[#E9EFF3] text-[#4A626C]"
                              }`}
                            >
                              {ticket.priority}
                            </span>
                            {ticket.charger && (
                              <span className="rounded bg-[#152C35] px-1.5 py-0.5 font-display text-[11px] font-bold text-[#FFD43B] tabular-nums">
                                {formatChargerCode(ticket.charger.id)}
                              </span>
                            )}
                            {ticket.isDemoSimulated && (
                              <span className="rounded bg-[#FFD43B]/40 px-1.5 py-0.5 text-[10px] font-bold text-[#152C35]">
                                DEMO
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 text-sm font-semibold text-[#152C35]">
                            {ticket.issue}
                          </p>

                          <p className="mt-1 text-xs text-[#4A626C]">
                            {ticket.charger
                              ? `${ticket.charger.stationName} · ${normalizeCityName(ticket.charger.city)}, ${normalizeStateName(ticket.charger.state)}`
                              : "Charger reference unavailable"}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              (ticket.status || "").toLowerCase() === "open"
                                ? "bg-[#FDF5DF] text-[#7D5500]"
                                : "bg-[#E5F4F2] text-[#005F56]"
                            }`}
                          >
                            {ticket.status}
                          </span>
                          <p className="mt-1.5 flex items-center justify-end gap-1 text-[11px] text-[#4A626C]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {elapsed ?? formatAbsoluteTimestamp(ticket.createdAt)}
                            </span>
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Dedicated Ticket Detail Panel */}
            {selectedTicket && (
              <aside
                aria-label="Selected ticket details"
                className="h-fit rounded-md border border-[#D4DFE5] bg-white lg:sticky lg:top-20 lg:col-span-5"
              >
                <div className="border-b border-[#D4DFE5] bg-[#F2F5F7] px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#152C35] px-2.5 py-0.5 font-display text-sm font-bold text-[#FFD43B] tabular-nums">
                        {formatTicketCode(selectedTicket.id)}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${
                          (selectedTicket.priority || "").toLowerCase() ===
                          "high"
                            ? "bg-[#FBEBEB] text-[#9E2B2B]"
                            : (selectedTicket.priority || "").toLowerCase() ===
                                "medium"
                              ? "bg-[#FDF5DF] text-[#7D5500]"
                              : "bg-[#E9EFF3] text-[#4A626C]"
                        }`}
                      >
                        {selectedTicket.priority} Priority
                      </span>
                    </div>

                    <span
                      className={`rounded px-2.5 py-0.5 text-xs font-bold uppercase ${
                        (selectedTicket.status || "").toLowerCase() === "open"
                          ? "bg-[#FDF5DF] text-[#7D5500]"
                          : "bg-[#E5F4F2] text-[#005F56]"
                      }`}
                    >
                      {selectedTicket.status}
                    </span>
                  </div>

                  <h2 className="mt-2.5 font-display text-xl font-bold text-[#152C35]">
                    {selectedTicket.issue}
                  </h2>

                  <p className="mt-1 text-xs text-[#4A626C]">
                    Created {formatAbsoluteTimestamp(selectedTicket.createdAt)}
                    {formatElapsedDuration(selectedTicket.createdAt)
                      ? ` (${formatElapsedDuration(selectedTicket.createdAt)})`
                      : ""}
                  </p>
                </div>

                <div className="space-y-4 p-5 text-xs">
                  {selectedTicketCharger && (
                    <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4A626C]">
                            Associated Charger
                          </p>
                          <p className="mt-1 font-display text-base font-bold text-[#152C35]">
                            {formatChargerCode(selectedTicketCharger.id)} ·{" "}
                            {selectedTicketCharger.stationName}
                          </p>
                          <p className="mt-0.5 text-[#4A626C]">
                            {normalizeCityName(selectedTicketCharger.city)},{" "}
                            {normalizeStateName(selectedTicketCharger.state)} ·{" "}
                            {normalizeOperatorName(
                              selectedTicketCharger.operator,
                            )}
                          </p>
                        </div>
                        <StatusBadge
                          status={selectedTicketCharger.status}
                          compact
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#D4DFE5] pt-3">
                        <button
                          type="button"
                          disabled={
                            !isValidCoordinate(
                              selectedTicketCharger.latitude,
                              selectedTicketCharger.longitude,
                            )
                          }
                          onClick={() => locateOnMap(selectedTicketCharger.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35] hover:bg-[#E9EFF3] disabled:opacity-45"
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          Locate on map
                        </button>

                        {normalizeChargerStatus(selectedTicketCharger.status) !==
                          "Online" && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingSetOnlineChargerId(
                                selectedTicketCharger.id,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#A7DCD6] bg-[#E5F4F2] px-2.5 py-1.5 text-xs font-semibold text-[#005F56] hover:bg-[#CDEBE7]"
                          >
                            Set Charger Online
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {(selectedTicket.status || "").toLowerCase() === "open" ? (
                    <div className="border-t border-[#E6ECEF] pt-4">
                      <button
                        type="button"
                        onClick={() => setPendingResolve(selectedTicket)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#007F73] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#00665C]"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Resolve Ticket {formatTicketCode(selectedTicket.id)}
                      </button>
                      <p className="mt-2 text-[11px] text-[#4A626C]">
                        Resolving closes the ticket without automatically
                        changing charger status. Confirm charger Online status
                        separately when hardware is verified.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-md border border-[#A7DCD6] bg-[#E5F4F2] p-3 text-xs font-medium text-[#005F56]">
                      This ticket is marked Resolved.
                    </div>
                  )}
                </div>
              </aside>
            )}
          </div>
        )}
      </main>

      {/* Native <dialog> for Creating a Ticket */}
      <dialog
        ref={createDialogRef}
        aria-labelledby="create-ticket-title"
        onCancel={(e) => {
          if (formSubmitting) {
            e.preventDefault();
            return;
          }
          setCreateOpen(false);
        }}
        className="w-full max-w-md shadow-xl"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#AE7800]">
                <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                Maintenance Dispatch
              </p>
              <h1
                id="create-ticket-title"
                className="mt-1 font-display text-xl font-bold text-[#152C35]"
              >
                Create Maintenance Ticket
              </h1>
            </div>
            <button
              type="button"
              disabled={formSubmitting}
              onClick={() => setCreateOpen(false)}
              aria-label="Close create ticket dialog"
              className="rounded p-1 text-[#4A626C] hover:bg-[#F2F5F7] hover:text-[#152C35]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="ticket-charger"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Charger Unit
              </label>
              <select
                id="ticket-charger"
                required
                value={formChargerId}
                onChange={(e) => setFormChargerId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#B8C7D0] bg-white px-3 py-2 text-xs font-medium text-[#152C35]"
              >
                <option value="">Select a charger...</option>
                {chargers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatChargerCode(c.id)} — {c.stationName} (
                    {normalizeCityName(c.city)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ticket-issue"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Issue Description
              </label>
              <textarea
                id="ticket-issue"
                rows={3}
                required
                minLength={3}
                maxLength={500}
                value={formIssue}
                onChange={(e) => setFormIssue(e.target.value)}
                placeholder="Describe the observed hardware or connectivity fault"
                className="mt-1.5 w-full rounded-md border border-[#B8C7D0] bg-white px-3 py-2 text-xs text-[#152C35] placeholder:text-[#7A9099]"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-priority"
                className="block text-xs font-semibold text-[#152C35]"
              >
                Priority
              </label>
              <select
                id="ticket-priority"
                value={formPriority}
                onChange={(e) =>
                  setFormPriority(e.target.value as TicketPriority)
                }
                className="mt-1.5 w-full rounded-md border border-[#B8C7D0] bg-white px-3 py-2 text-xs font-semibold text-[#152C35]"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            {formError && (
              <div className="rounded-md border border-[#F0BABA] bg-[#FBEBEB] px-3 py-2 text-xs text-[#9E2B2B]">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2.5 border-t border-[#E6ECEF] pt-4">
              <button
                type="button"
                disabled={formSubmitting}
                onClick={() => setCreateOpen(false)}
                className="rounded-md border border-[#D4DFE5] bg-white px-4 py-2 text-xs font-semibold text-[#152C35] hover:bg-[#F2F5F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSubmitting}
                className="rounded-md bg-[#FFD43B] px-4 py-2 text-xs font-bold text-[#152C35] hover:bg-[#F2C41F] disabled:opacity-60"
              >
                {formSubmitting ? "Submitting..." : "Submit Ticket"}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      <ConfirmDialog
        open={pendingResolve !== null}
        title={`Resolve ${pendingResolve ? formatTicketCode(pendingResolve.id) : ""}?`}
        description="This marks the maintenance ticket Resolved. Charger operational status will not be altered automatically."
        confirmLabel="Resolve Ticket"
        tone="teal"
        busy={confirmBusy}
        onConfirm={handleConfirmResolve}
        onCancel={() => setPendingResolve(null)}
      />

      <ConfirmDialog
        open={pendingSetOnlineChargerId !== null}
        title={
          pendingSetOnlineChargerId
            ? `Set ${formatChargerCode(pendingSetOnlineChargerId)} to Online?`
            : ""
        }
        description="Confirm that field verification is complete and mark this charger unit Online."
        confirmLabel="Set Online"
        tone="teal"
        busy={confirmBusy}
        onConfirm={handleConfirmSetOnline}
        onCancel={() => setPendingSetOnlineChargerId(null)}
      />
    </div>
  );
}
