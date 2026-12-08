"use client";

import { useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  MapPin,
  RotateCcw,
  Search,
  Zap,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { StatusBadge } from "@/components/GridwatchMarks";
import { TopBar } from "@/components/TopBar";
import {
  DEFAULT_NETWORK_FILTERS,
  useGridwatch,
} from "@/context/GridwatchContext";
import {
  formatChargerCode,
  isValidCoordinate,
  normalizeChargerStatus,
  normalizeCityName,
  normalizeConnectorType,
  normalizeOperatorName,
  normalizeStateName,
} from "@/lib/normalization";
import type { Charger, ChargerStatus } from "@/lib/types";

type SortColumn =
  | "id"
  | "stationName"
  | "location"
  | "operator"
  | "connectorType"
  | "powerKw"
  | "status";

const PAGE_SIZE = 25;
const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function AssetsWorkspaceInner({
  initialTab,
}: {
  initialTab: "chargers" | "stations";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightParam = searchParams.get("highlight");
  const highlightId = highlightParam ? Number(highlightParam) : null;

  const {
    chargers,
    stations,
    isInitialLoading,
    isDemoMode,
    updateChargerStatus,
    setSelectedChargerId,
    setNetworkFilters,
    triggerFitBounds,
  } = useGridwatch();

  const [activeTab, setActiveTab] = useState<"chargers" | "stations">(
    highlightId && Number.isInteger(highlightId) ? "chargers" : initialTab,
  );
  const [search, setSearch] = useState(
    highlightId && Number.isInteger(highlightId)
      ? formatChargerCode(highlightId)
      : "",
  );
  const [stateFilter, setStateFilter] = useState("All");
  const [operatorFilter, setOperatorFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"All" | ChargerStatus>("All");
  const [connectorFilter, setConnectorFilter] = useState("All");

  const [sortCol, setSortCol] = useState<SortColumn>("id");
  const [sortDir, setSortDir] = useState<"ascending" | "descending">(
    "ascending",
  );
  const [sortAnnouncement, setSortAnnouncement] = useState("");
  const [page, setPage] = useState(1);

  const [expandedStationKeys, setExpandedStationKeys] = useState<Set<string>>(
    new Set(),
  );

  const [pendingStatusAction, setPendingStatusAction] = useState<{
    charger: Charger;
    nextStatus: ChargerStatus;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const stateOptions = useMemo(() => {
    const s = new Set<string>();
    for (const c of chargers) s.add(normalizeStateName(c.state));
    return ["All", ...Array.from(s).sort((a, b) => collator.compare(a, b))];
  }, [chargers]);

  const operatorOptions = useMemo(() => {
    const s = new Set<string>();
    for (const c of chargers) s.add(normalizeOperatorName(c.operator));
    return ["All", ...Array.from(s).sort((a, b) => collator.compare(a, b))];
  }, [chargers]);

  const connectorOptions = useMemo(() => {
    const s = new Set<string>();
    for (const c of chargers) s.add(normalizeConnectorType(c.connectorType));
    return ["All", ...Array.from(s).sort((a, b) => collator.compare(a, b))];
  }, [chargers]);

  const filteredChargers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chargers.filter((c) => {
      if (q) {
        const matches =
          formatChargerCode(c.id).toLowerCase().includes(q) ||
          c.stationName.toLowerCase().includes(q) ||
          normalizeCityName(c.city).toLowerCase().includes(q) ||
          normalizeStateName(c.state).toLowerCase().includes(q) ||
          normalizeOperatorName(c.operator).toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (stateFilter !== "All" && normalizeStateName(c.state) !== stateFilter) {
        return false;
      }
      if (
        operatorFilter !== "All" &&
        normalizeOperatorName(c.operator) !== operatorFilter
      ) {
        return false;
      }
      if (
        statusFilter !== "All" &&
        normalizeChargerStatus(c.status) !== statusFilter
      ) {
        return false;
      }
      if (
        connectorFilter !== "All" &&
        normalizeConnectorType(c.connectorType) !== connectorFilter
      ) {
        return false;
      }
      return true;
    });
  }, [chargers, search, stateFilter, operatorFilter, statusFilter, connectorFilter]);

  const sortedChargers = useMemo(() => {
    const factor = sortDir === "ascending" ? 1 : -1;
    return [...filteredChargers].sort((a, b) => {
      switch (sortCol) {
        case "id":
          return factor * (a.id - b.id);
        case "powerKw":
          return factor * ((Number(a.powerKw) || 0) - (Number(b.powerKw) || 0));
        case "stationName":
          return factor * collator.compare(a.stationName, b.stationName);
        case "location":
          return (
            factor *
            collator.compare(
              `${normalizeCityName(a.city)}, ${normalizeStateName(a.state)}`,
              `${normalizeCityName(b.city)}, ${normalizeStateName(b.state)}`,
            )
          );
        case "operator":
          return (
            factor *
            collator.compare(
              normalizeOperatorName(a.operator),
              normalizeOperatorName(b.operator),
            )
          );
        case "connectorType":
          return (
            factor *
            collator.compare(
              normalizeConnectorType(a.connectorType),
              normalizeConnectorType(b.connectorType),
            )
          );
        case "status":
          return (
            factor *
            collator.compare(
              normalizeChargerStatus(a.status),
              normalizeChargerStatus(b.status),
            )
          );
      }
    });
  }, [filteredChargers, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedChargers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedChargers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return sortedChargers.slice(start, start + PAGE_SIZE);
  }, [sortedChargers, safePage]);

  const filteredStations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stations.filter((st) => {
      if (q) {
        const matches =
          st.stationName.toLowerCase().includes(q) ||
          st.city.toLowerCase().includes(q) ||
          st.state.toLowerCase().includes(q) ||
          st.operator.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (stateFilter !== "All" && st.state !== stateFilter) return false;
      if (operatorFilter !== "All" && st.operator !== operatorFilter)
        return false;
      if (statusFilter === "Online" && st.onlineCount === 0) return false;
      if (statusFilter === "Offline" && st.offlineCount === 0) return false;
      if (statusFilter === "Maintenance" && st.maintenanceCount === 0)
        return false;
      return true;
    });
  }, [stations, search, stateFilter, operatorFilter, statusFilter]);

  function handleSort(column: SortColumn, label: string) {
    const nextDir =
      sortCol === column && sortDir === "ascending"
        ? "descending"
        : "ascending";
    setSortCol(column);
    setSortDir(nextDir);
    setPage(1);
    setSortAnnouncement(
      `Sorted by ${label}, ${nextDir}, ${filteredChargers.length} rows`,
    );
  }

  function handleLocateChargerOnMap(chargerId: number) {
    setNetworkFilters(DEFAULT_NETWORK_FILTERS);
    setSelectedChargerId(chargerId);
    triggerFitBounds();
    router.push("/");
  }

  function toggleStationExpand(key: string) {
    setExpandedStationKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function resetAllFilters() {
    setSearch("");
    setStateFilter("All");
    setOperatorFilter("All");
    setStatusFilter("All");
    setConnectorFilter("All");
    setPage(1);
  }

  async function confirmStatusChange() {
    if (!pendingStatusAction) return;
    setConfirmBusy(true);
    const res = await updateChargerStatus(
      pendingStatusAction.charger.id,
      pendingStatusAction.nextStatus,
    );
    setConfirmBusy(false);
    setPendingStatusAction(null);
    setActionFeedback({
      type: res.ok ? "success" : "error",
      text: res.message,
    });
  }

  const hasFilters =
    search !== "" ||
    stateFilter !== "All" ||
    operatorFilter !== "All" ||
    statusFilter !== "All" ||
    connectorFilter !== "All";

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
      <TopBar />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6">
        {/* Header & Tab Switcher */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#D4DFE5] pb-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#152C35] sm:text-3xl">
              Infrastructure Assets
            </h1>
            <p className="mt-1 text-sm text-[#4A626C]">
              Inspect individual charger units or grouped physical stations across{" "}
              <span className="font-semibold text-[#152C35] tabular-nums">
                {chargers.length}
              </span>{" "}
              chargers and{" "}
              <span className="font-semibold text-[#152C35] tabular-nums">
                {stations.length}
              </span>{" "}
              distinct station locations.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Asset directory views"
            className="inline-flex rounded-md border border-[#B8C7D0] bg-white p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "chargers"}
              onClick={() => {
                setActiveTab("chargers");
                setPage(1);
              }}
              className={`rounded px-4 py-1.5 text-sm font-semibold transition-colors ${
                activeTab === "chargers"
                  ? "bg-[#152C35] text-white"
                  : "text-[#4A626C] hover:text-[#152C35]"
              }`}
            >
              Individual Chargers ({filteredChargers.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "stations"}
              onClick={() => setActiveTab("stations")}
              className={`rounded px-4 py-1.5 text-sm font-semibold transition-colors ${
                activeTab === "stations"
                  ? "bg-[#152C35] text-white"
                  : "text-[#4A626C] hover:text-[#152C35]"
              }`}
            >
              Charging Stations ({filteredStations.length})
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {actionFeedback && (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between rounded-md border px-4 py-2.5 text-xs font-medium ${
              actionFeedback.type === "success"
                ? "border-[#A7DCD6] bg-[#E5F4F2] text-[#005F56]"
                : "border-[#F0BABA] bg-[#FBEBEB] text-[#9E2B2B]"
            }`}
          >
            <span>{actionFeedback.text}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Filter Controls */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-md border border-[#D4DFE5] bg-white p-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A626C]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search assets"
              placeholder="Search CH-ID, station, city, or operator..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-[#B8C7D0] bg-[#F2F5F7] py-1.5 pl-8 pr-3 text-xs font-medium text-[#152C35] placeholder:text-[#7A9099]"
            />
          </div>

          <select
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
          >
            {stateOptions.map((st) => (
              <option key={st} value={st}>
                {st === "All" ? "All States" : st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by operator"
            value={operatorFilter}
            onChange={(e) => {
              setOperatorFilter(e.target.value);
              setPage(1);
            }}
            className="max-w-[210px] rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
          >
            {operatorOptions.map((op) => (
              <option key={op} value={op}>
                {op === "All" ? "All Operators" : op}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "All" | ChargerStatus);
              setPage(1);
            }}
            className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
          >
            <option value="All">All Statuses</option>
            <option value="Online">Online</option>
            <option value="Offline">Offline</option>
            <option value="Maintenance">Maintenance</option>
          </select>

          {activeTab === "chargers" && (
            <select
              aria-label="Filter by connector"
              value={connectorFilter}
              onChange={(e) => {
                setConnectorFilter(e.target.value);
                setPage(1);
              }}
              className="max-w-[210px] rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
            >
              {connectorOptions.map((conn) => (
                <option key={conn} value={conn}>
                  {conn === "All" ? "All Connectors" : conn}
                </option>
              ))}
            </select>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-md border border-[#B8C7D0] bg-[#F2F5F7] px-2.5 py-1.5 text-xs font-semibold text-[#152C35] hover:bg-[#E1E8EC]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        <p role="status" className="visually-hidden">
          {sortAnnouncement}
        </p>

        {isInitialLoading ? (
          <div className="mt-6 rounded-md border border-[#D4DFE5] bg-white p-12 text-center text-sm text-[#4A626C]">
            Loading asset records...
          </div>
        ) : activeTab === "chargers" ? (
          <section className="mt-4">
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="chargers-table-caption"
              className="overflow-x-auto rounded-md border border-[#D4DFE5] bg-white"
            >
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <caption id="chargers-table-caption" className="visually-hidden">
                  Individual EV chargers directory
                </caption>
                <thead className="border-b border-[#D4DFE5] bg-[#152C35] text-white">
                  <tr>
                    {(
                      [
                        ["id", "Charger ID"],
                        ["stationName", "Station"],
                        ["location", "Location"],
                        ["operator", "Operator"],
                        ["connectorType", "Connector"],
                        ["powerKw", "Rated Capacity"],
                        ["status", "Recorded Status"],
                      ] as [SortColumn, string][]
                    ).map(([col, label]) => {
                      const active = sortCol === col;
                      return (
                        <th
                          key={col}
                          scope="col"
                          aria-sort={active ? sortDir : undefined}
                          className="p-0 font-semibold"
                        >
                          <button
                            type="button"
                            title={`Sort by ${label}`}
                            onClick={() => handleSort(col, label)}
                            className="flex w-full items-center justify-between gap-1.5 px-3.5 py-3 text-left text-xs font-semibold text-white hover:bg-[#22414E]"
                          >
                            <span>{label}</span>
                            {active ? (
                              sortDir === "ascending" ? (
                                <ArrowUp
                                  className="h-3.5 w-3.5 text-[#FFD43B]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ArrowDown
                                  className="h-3.5 w-3.5 text-[#FFD43B]"
                                  aria-hidden="true"
                                />
                              )
                            ) : (
                              <ArrowUpDown
                                className="h-3.5 w-3.5 text-[#7A9099]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </th>
                      );
                    })}
                    <th scope="col" className="px-3.5 py-3 text-xs font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#E6ECEF] text-[#152C35]">
                  {pagedChargers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-sm text-[#4A626C]"
                      >
                        No chargers match your filters.
                      </td>
                    </tr>
                  ) : (
                    pagedChargers.map((charger) => {
                      const status = normalizeChargerStatus(charger.status);
                      const hasCoords = isValidCoordinate(
                        charger.latitude,
                        charger.longitude,
                      );
                      const highlighted = highlightId === charger.id;

                      return (
                        <tr
                          key={charger.id}
                          className={`transition-colors hover:bg-[#F2F5F7] ${
                            highlighted ? "bg-[#FDF5DF]/70" : ""
                          }`}
                        >
                          <td className="px-3.5 py-3 font-display text-sm font-bold tabular-nums">
                            {formatChargerCode(charger.id)}
                          </td>
                          <td className="px-3.5 py-3 font-semibold">
                            <div className="max-w-[240px] truncate" title={charger.stationName}>
                              {charger.stationName}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-[#4A626C]">
                            {normalizeCityName(charger.city)},{" "}
                            {normalizeStateName(charger.state)}
                          </td>
                          <td className="px-3.5 py-3">
                            {normalizeOperatorName(charger.operator)}
                          </td>
                          <td className="px-3.5 py-3 text-[#4A626C]">
                            {normalizeConnectorType(charger.connectorType)}
                          </td>
                          <td className="px-3.5 py-3 font-display text-sm font-bold tabular-nums">
                            {Number(charger.powerKw) || 0} kW
                          </td>
                          <td className="px-3.5 py-3">
                            <StatusBadge status={status} compact />
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!hasCoords}
                                onClick={() =>
                                  handleLocateChargerOnMap(charger.id)
                                }
                                title={
                                  hasCoords
                                    ? "Locate this charger on the network map"
                                    : "Coordinates missing for this unit"
                                }
                                className="inline-flex items-center gap-1 rounded border border-[#B8C7D0] bg-white px-2 py-1 text-[11px] font-semibold text-[#152C35] hover:bg-[#E9EFF3] disabled:opacity-45"
                              >
                                <MapPin
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Map
                              </button>

                              {status === "Online" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingStatusAction({
                                      charger,
                                      nextStatus: "Offline",
                                    })
                                  }
                                  className="rounded border border-[#F0BABA] bg-[#FBEBEB] px-2 py-1 text-[11px] font-semibold text-[#9E2B2B] hover:bg-[#F5D6D6]"
                                >
                                  Set Offline
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingStatusAction({
                                      charger,
                                      nextStatus: "Online",
                                    })
                                  }
                                  className="rounded border border-[#A7DCD6] bg-[#E5F4F2] px-2 py-1 text-[11px] font-semibold text-[#005F56] hover:bg-[#CDEBE7]"
                                >
                                  Set Online
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {sortedChargers.length > PAGE_SIZE && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#D4DFE5] bg-white px-4 py-2.5 text-xs text-[#4A626C]">
                <span className="tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, sortedChargers.length)} of{" "}
                  {sortedChargers.length} chargers
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-[#B8C7D0] bg-white px-3 py-1 font-semibold text-[#152C35] hover:bg-[#F2F5F7] disabled:opacity-45"
                  >
                    Previous
                  </button>
                  <span className="font-display font-bold text-[#152C35] tabular-nums">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded border border-[#B8C7D0] bg-white px-3 py-1 font-semibold text-[#152C35] hover:bg-[#F2F5F7] disabled:opacity-45"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          /* Stations View */
          <section className="mt-4">
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="stations-table-caption"
              className="overflow-x-auto rounded-md border border-[#D4DFE5] bg-white"
            >
              <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                <caption id="stations-table-caption" className="visually-hidden">
                  Aggregated EV charging stations directory
                </caption>
                <thead className="border-b border-[#D4DFE5] bg-[#152C35] text-white">
                  <tr>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Station & Location
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Operator
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Chargers
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Online / Offline / Maint
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Current Online %
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Installed Power
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Units
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECEF] text-[#152C35]">
                  {filteredStations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-sm text-[#4A626C]"
                      >
                        No charging stations match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredStations.map((station) => {
                      const expanded = expandedStationKeys.has(station.key);
                      const allOnline =
                        station.onlineCount === station.totalChargers &&
                        station.totalChargers > 0;
                      const noneOnline = station.onlineCount === 0;

                      return (
                        <React.Fragment key={station.key}>
                          <tr className="transition-colors hover:bg-[#F2F5F7]">
                            <td className="px-3.5 py-3">
                              <div className="font-semibold text-[#152C35]">
                                {station.stationName}
                              </div>
                              <div className="mt-0.5 text-[#4A626C]">
                                {station.city}, {station.state}
                              </div>
                            </td>
                            <td className="px-3.5 py-3">{station.operator}</td>
                            <td className="px-3.5 py-3 font-display text-sm font-bold tabular-nums">
                              {station.totalChargers}
                            </td>
                            <td className="px-3.5 py-3 font-display text-sm font-bold tabular-nums">
                              <span className="text-[#007F73]">
                                {station.onlineCount}
                              </span>
                              <span className="mx-1 text-[#B8C7D0]">/</span>
                              <span className="text-[#C74242]">
                                {station.offlineCount}
                              </span>
                              <span className="mx-1 text-[#B8C7D0]">/</span>
                              <span className="text-[#AE7800]">
                                {station.maintenanceCount}
                              </span>
                            </td>
                            <td className="px-3.5 py-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded px-2 py-0.5 font-display text-xs font-bold tabular-nums ${
                                    allOnline
                                      ? "bg-[#E5F4F2] text-[#005F56]"
                                      : noneOnline
                                        ? "bg-[#FBEBEB] text-[#9E2B2B]"
                                        : "bg-[#FDF5DF] text-[#7D5500]"
                                  }`}
                                >
                                  {station.onlinePercentage}%
                                </span>
                                <span className="text-[11px] text-[#4A626C]">
                                  {allOnline
                                    ? "All online"
                                    : noneOnline
                                      ? "No units online"
                                      : "Partial"}
                                </span>
                              </div>
                            </td>
                            <td className="px-3.5 py-3 font-display text-sm font-bold tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Zap
                                  className="h-3.5 w-3.5 text-[#AE7800]"
                                  aria-hidden="true"
                                />
                                {station.totalPowerKw.toLocaleString()} kW
                              </span>
                            </td>
                            <td className="px-3.5 py-3">
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => toggleStationExpand(station.key)}
                                className="inline-flex items-center gap-1 rounded border border-[#B8C7D0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#152C35] hover:bg-[#E9EFF3]"
                              >
                                {expanded ? (
                                  <ChevronDown
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ChevronRight
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                {expanded ? "Hide" : "Inspect"} (
                                {station.totalChargers})
                              </button>
                            </td>
                          </tr>

                          {expanded && (
                            <tr className="bg-[#F2F5F7]">
                              <td colSpan={7} className="px-4 py-3">
                                <div className="rounded-md border border-[#D4DFE5] bg-white">
                                  <div className="border-b border-[#E6ECEF] px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#4A626C]">
                                    Station Chargers ({station.chargers.length})
                                  </div>
                                  <ul className="divide-y divide-[#E6ECEF]">
                                    {station.chargers.map((unit) => (
                                      <li
                                        key={unit.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                                      >
                                        <div className="flex flex-wrap items-center gap-3">
                                          <span className="font-display text-xs font-bold text-[#152C35] tabular-nums">
                                            {formatChargerCode(unit.id)}
                                          </span>
                                          <span className="text-xs text-[#4A626C]">
                                            {normalizeConnectorType(
                                              unit.connectorType,
                                            )}
                                          </span>
                                          <span className="font-display text-xs font-bold text-[#152C35] tabular-nums">
                                            {unit.powerKw} kW
                                          </span>
                                          <span className="text-[11px] text-[#4A626C]">
                                            {unit.usageType}
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <StatusBadge
                                            status={unit.status}
                                            compact
                                          />
                                          <button
                                            type="button"
                                            disabled={
                                              !isValidCoordinate(
                                                unit.latitude,
                                                unit.longitude,
                                              )
                                            }
                                            onClick={() =>
                                              handleLocateChargerOnMap(unit.id)
                                            }
                                            className="inline-flex items-center gap-1 rounded border border-[#B8C7D0] bg-white px-2 py-1 text-[11px] font-semibold text-[#152C35] hover:bg-[#F2F5F7] disabled:opacity-45"
                                          >
                                            <MapPin
                                              className="h-3 w-3"
                                              aria-hidden="true"
                                            />
                                            Locate on map
                                          </button>
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      <ConfirmDialog
        open={pendingStatusAction !== null}
        title={
          pendingStatusAction
            ? `Set ${formatChargerCode(pendingStatusAction.charger.id)} to ${pendingStatusAction.nextStatus}?`
            : ""
        }
        description={
          isDemoMode
            ? "This status update runs in your isolated demo browser session without modifying the shared database."
            : "Confirming will update this charger's recorded status in PostgreSQL."
        }
        confirmLabel={`Confirm ${pendingStatusAction?.nextStatus ?? ""}`}
        tone={
          pendingStatusAction?.nextStatus === "Offline" ? "danger" : "teal"
        }
        busy={confirmBusy}
        onConfirm={confirmStatusChange}
        onCancel={() => setPendingStatusAction(null)}
      />
    </div>
  );
}

export function AssetsWorkspace({
  initialTab = "chargers",
}: {
  initialTab?: "chargers" | "stations";
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
          <TopBar />
          <div className="p-8 text-center text-sm text-[#4A626C]">
            Loading assets workspace...
          </div>
        </div>
      }
    >
      <AssetsWorkspaceInner initialTab={initialTab} />
    </Suspense>
  );
}
