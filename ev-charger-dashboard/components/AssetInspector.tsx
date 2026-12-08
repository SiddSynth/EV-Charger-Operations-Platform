"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  Plus,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { StatusBadge } from "@/components/GridwatchMarks";
import { useGridwatch } from "@/context/GridwatchContext";
import {
  formatAbsoluteTimestamp,
  formatChargerCode,
  formatElapsedDuration,
  formatTicketCode,
  isValidCoordinate,
  normalizeChargerStatus,
  normalizeCityName,
  normalizeConnectorType,
  normalizeOperatorName,
  normalizeStateName,
} from "@/lib/normalization";
import type {
  Charger,
  ChargerStatus,
  MaintenanceTicket,
  TicketPriority,
} from "@/lib/types";

interface AssetInspectorProps {
  charger: Charger;
  tickets: MaintenanceTicket[];
  onClose: () => void;
}

export function AssetInspector({
  charger,
  tickets,
  onClose,
}: AssetInspectorProps) {
  const {
    isDemoMode,
    updateChargerStatus,
    createMaintenanceTicket,
    resolveMaintenanceTicket,
  } = useGridwatch();

  const [showTicketForm, setShowTicketForm] = useState(false);
  const [issue, setIssue] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("High");
  const [submitting, setSubmitting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    simulated?: boolean;
  } | null>(null);

  const [pendingStatusChange, setPendingStatusChange] =
    useState<ChargerStatus | null>(null);
  const [pendingResolveTicket, setPendingResolveTicket] =
    useState<MaintenanceTicket | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const currentStatus = normalizeChargerStatus(charger.status);
  const hasValidCoords = isValidCoordinate(charger.latitude, charger.longitude);

  const sortedTickets = [...tickets].sort((a, b) => {
    const aOpen = (a.status || "").toLowerCase() === "open";
    const bOpen = (b.status || "").toLowerCase() === "open";
    if (aOpen !== bOpen) return aOpen ? -1 : 1;
    return b.id - a.id;
  });

  const openTickets = sortedTickets.filter(
    (t) => (t.status || "").toLowerCase() === "open",
  );

  async function handleConfirmStatusChange() {
    if (!pendingStatusChange) return;
    setConfirmBusy(true);
    const result = await updateChargerStatus(charger.id, pendingStatusChange);
    setConfirmBusy(false);
    setPendingStatusChange(null);
    setFeedback({
      type: result.ok ? "success" : "error",
      text: result.message,
      simulated: result.simulated,
    });
  }

  async function handleConfirmResolveTicket() {
    if (!pendingResolveTicket) return;
    setConfirmBusy(true);
    const result = await resolveMaintenanceTicket(pendingResolveTicket.id);
    setConfirmBusy(false);
    setPendingResolveTicket(null);
    setFeedback({
      type: result.ok ? "success" : "error",
      text: result.message,
      simulated: result.simulated,
    });
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    const result = await createMaintenanceTicket(charger.id, issue, priority);
    setSubmitting(false);

    if (result.ok) {
      setIssue("");
      setPriority("High");
      setShowTicketForm(false);
    }

    setFeedback({
      type: result.ok ? "success" : "error",
      text: result.message,
      simulated: result.simulated,
    });
  }

  return (
    <aside
      aria-label={`Inspector for ${formatChargerCode(charger.id)}`}
      className="flex h-full flex-col bg-white"
    >
      {/* Inspector Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#D4DFE5] bg-[#F2F5F7] px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#152C35] px-2 py-0.5 font-display text-xs font-bold tracking-wide text-[#FFD43B] tabular-nums">
              {formatChargerCode(charger.id)}
            </span>
            <StatusBadge status={currentStatus} compact />
          </div>
          <h2 className="mt-1.5 truncate font-display text-lg font-bold leading-snug text-[#152C35]">
            {charger.stationName}
          </h2>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#4A626C]">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {normalizeCityName(charger.city)}, {normalizeStateName(charger.state)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close asset inspector"
          className="rounded-md p-1.5 text-[#4A626C] hover:bg-[#E1E8EC] hover:text-[#152C35]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="gw-scroll flex-1 space-y-4 overflow-y-auto p-4">
        {isDemoMode && (
          <div className="rounded-md border border-[#EBD18D] bg-[#FDF5DF] px-3 py-2 text-xs text-[#7D5500]">
            <span className="font-semibold">Demo Sandbox active:</span> Status
            changes and maintenance tickets are simulated in this browser session
            without altering the shared database.
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-md border px-3 py-2.5 text-xs font-medium ${
              feedback.type === "success"
                ? "border-[#A7DCD6] bg-[#E5F4F2] text-[#005F56]"
                : "border-[#F0BABA] bg-[#FBEBEB] text-[#9E2B2B]"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Technical Specifications Grid */}
        <dl className="grid grid-cols-2 gap-2.5 rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3 text-xs">
          <div>
            <dt className="font-medium text-[#4A626C]">Operator</dt>
            <dd className="mt-0.5 font-semibold text-[#152C35]">
              {normalizeOperatorName(charger.operator)}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-[#4A626C]">Rated Power</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-display text-sm font-bold text-[#152C35] tabular-nums">
              <Zap className="h-3.5 w-3.5 text-[#AE7800]" aria-hidden="true" />
              {Number(charger.powerKw) || 0} kW
            </dd>
          </div>
          <div>
            <dt className="font-medium text-[#4A626C]">Connector</dt>
            <dd className="mt-0.5 font-semibold text-[#152C35]">
              {normalizeConnectorType(charger.connectorType)}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-[#4A626C]">Usage Access</dt>
            <dd className="mt-0.5 font-semibold text-[#152C35]">
              {charger.usageType || "Not specified"}
            </dd>
          </div>
          <div className="col-span-2 border-t border-[#D4DFE5] pt-2">
            <dt className="font-medium text-[#4A626C]">Coordinates</dt>
            <dd className="mt-0.5 font-mono text-[11px] text-[#152C35] tabular-nums">
              {hasValidCoords
                ? `${charger.latitude.toFixed(5)}, ${charger.longitude.toFixed(5)}`
                : "Invalid or missing coordinates"}
            </dd>
          </div>
        </dl>

        {/* Operational Status Controls */}
        <section aria-labelledby="inspector-status-heading">
          <div className="flex items-center justify-between">
            <h3
              id="inspector-status-heading"
              className="text-xs font-bold uppercase tracking-wider text-[#4A626C]"
            >
              Operational Control
            </h3>
            <Link
              href={`/chargers?highlight=${charger.id}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#152C35] underline decoration-[#D4DFE5] underline-offset-4 hover:decoration-[#152C35]"
            >
              Full asset details
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2">
            {(["Online", "Offline", "Maintenance"] as ChargerStatus[]).map(
              (targetStatus) => {
                const isCurrent = currentStatus === targetStatus;
                const btnStyle =
                  targetStatus === "Online"
                    ? "border-[#007F73] text-[#005F56] hover:bg-[#E5F4F2]"
                    : targetStatus === "Offline"
                      ? "border-[#C74242] text-[#9E2B2B] hover:bg-[#FBEBEB]"
                      : "border-[#AE7800] text-[#7D5500] hover:bg-[#FDF5DF]";

                return (
                  <button
                    key={targetStatus}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => setPendingStatusChange(targetStatus)}
                    className={`rounded-md border px-2 py-2 text-xs font-semibold transition-colors disabled:cursor-default disabled:border-[#D4DFE5] disabled:bg-[#F2F5F7] disabled:text-[#7A9099] ${btnStyle}`}
                  >
                    {isCurrent ? `Current` : `Set ${targetStatus}`}
                  </button>
                );
              },
            )}
          </div>
        </section>

        {/* Maintenance Tickets Section */}
        <section aria-labelledby="inspector-tickets-heading">
          <div className="flex items-center justify-between">
            <h3
              id="inspector-tickets-heading"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#4A626C]"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Maintenance Tickets ({openTickets.length} open)</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowTicketForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md bg-[#FFD43B] px-2.5 py-1 text-xs font-bold text-[#152C35] transition-colors hover:bg-[#F2C41F]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {showTicketForm ? "Hide Form" : "Report Fault"}
            </button>
          </div>

          {showTicketForm && (
            <form
              onSubmit={handleSubmitTicket}
              className="mt-2.5 space-y-3 rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3"
            >
              <div>
                <label
                  htmlFor="inspector-issue"
                  className="block text-xs font-semibold text-[#152C35]"
                >
                  Issue description
                </label>
                <textarea
                  id="inspector-issue"
                  rows={2}
                  required
                  minLength={3}
                  maxLength={500}
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                  placeholder="e.g., CCS2 latch fault or offline comms unit"
                  className="mt-1 w-full rounded-md border border-[#B8C7D0] bg-white px-2.5 py-2 text-xs text-[#152C35] placeholder:text-[#7A9099]"
                />
              </div>

              <div className="flex items-end justify-between gap-2">
                <div className="flex-1">
                  <label
                    htmlFor="inspector-priority"
                    className="block text-xs font-semibold text-[#152C35]"
                  >
                    Priority
                  </label>
                  <select
                    id="inspector-priority"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as TicketPriority)
                    }
                    className="mt-1 w-full rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#152C35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#22414E] disabled:opacity-60"
                >
                  {submitting ? "Submitting..." : "Open Ticket"}
                </button>
              </div>
              <p className="text-[11px] text-[#4A626C]">
                Opening a ticket places {formatChargerCode(charger.id)} into
                Maintenance status.
              </p>
            </form>
          )}

          {sortedTickets.length === 0 ? (
            <div className="mt-2.5 rounded-md border border-[#D4DFE5] bg-[#F2F5F7] px-3 py-4 text-center text-xs text-[#4A626C]">
              No maintenance tickets recorded for this charger.
            </div>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {sortedTickets.map((ticket) => {
                const isOpen = (ticket.status || "").toLowerCase() === "open";
                const elapsed = formatElapsedDuration(ticket.createdAt);

                return (
                  <li
                    key={ticket.id}
                    className="rounded-md border border-[#D4DFE5] bg-white p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-xs font-bold text-[#152C35] tabular-nums">
                          {formatTicketCode(ticket.id)}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            ticket.priority.toLowerCase() === "high"
                              ? "bg-[#FBEBEB] text-[#9E2B2B]"
                              : ticket.priority.toLowerCase() === "medium"
                                ? "bg-[#FDF5DF] text-[#7D5500]"
                                : "bg-[#E9EFF3] text-[#4A626C]"
                          }`}
                        >
                          {ticket.priority}
                        </span>
                        {ticket.isDemoSimulated && (
                          <span className="rounded bg-[#FFD43B]/35 px-1.5 py-0.5 text-[10px] font-bold text-[#152C35]">
                            DEMO
                          </span>
                        )}
                      </div>

                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          isOpen
                            ? "bg-[#FDF5DF] text-[#7D5500]"
                            : "bg-[#E5F4F2] text-[#005F56]"
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs font-medium text-[#152C35]">
                      {ticket.issue}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#4A626C]">
                      <span>
                        {formatAbsoluteTimestamp(ticket.createdAt)}
                        {elapsed ? ` · ${elapsed}` : ""}
                      </span>

                      {isOpen && (
                        <button
                          type="button"
                          onClick={() => setPendingResolveTicket(ticket)}
                          className="inline-flex items-center gap-1 rounded bg-[#007F73] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#00665C]"
                        >
                          <CheckCircle2
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          Resolve
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={pendingStatusChange !== null}
        title={`Set ${formatChargerCode(charger.id)} to ${pendingStatusChange ?? ""}?`}
        description={
          isDemoMode
            ? `This will update ${formatChargerCode(charger.id)} (${charger.stationName}) to ${pendingStatusChange} inside your demo browser session. The shared database remains unchanged.`
            : `This will update the recorded status of ${formatChargerCode(charger.id)} (${charger.stationName}) to ${pendingStatusChange} in the PostgreSQL database.`
        }
        confirmLabel={`Confirm ${pendingStatusChange ?? ""}`}
        tone={
          pendingStatusChange === "Offline"
            ? "danger"
            : pendingStatusChange === "Online"
              ? "teal"
              : "primary"
        }
        busy={confirmBusy}
        onConfirm={handleConfirmStatusChange}
        onCancel={() => setPendingStatusChange(null)}
      />

      <ConfirmDialog
        open={pendingResolveTicket !== null}
        title={`Resolve ${pendingResolveTicket ? formatTicketCode(pendingResolveTicket.id) : ""}?`}
        description={`Resolving this ticket marks the issue closed. ${formatChargerCode(charger.id)} will stay in ${currentStatus} status until you explicitly confirm a status change.`}
        confirmLabel="Resolve Ticket"
        tone="teal"
        busy={confirmBusy}
        onConfirm={handleConfirmResolveTicket}
        onCancel={() => setPendingResolveTicket(null)}
      />
    </aside>
  );
}
