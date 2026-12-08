"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Crosshair,
  List,
  Map as MapIcon,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AssetInspector } from "@/components/AssetInspector";
import { StatusBadge, StatusSymbol } from "@/components/GridwatchMarks";
import { TopBar } from "@/components/TopBar";
import { useGridwatch } from "@/context/GridwatchContext";
import {
  formatChargerCode,
  isValidCoordinate,
  normalizeChargerStatus,
  normalizeCityName,
  normalizeConnectorType,
  normalizeOperatorName,
  normalizeStateName,
} from "@/lib/normalization";
import type { ChargerStatus } from "@/lib/types";

const NetworkMap = dynamic(() => import("@/components/NetworkMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#E8EEF2] text-sm font-medium text-[#4A626C]">
      Loading geographic map...
    </div>
  ),
});

export default function NetworkWorkspacePage() {
  const {
    chargers,
    tickets,
    stats,
    analytics,
    pollingState,
    pollingError,
    isInitialLoading,
    refreshNow,
    networkFilters,
    setNetworkFilters,
    resetNetworkFilters,
    selectedChargerId,
    setSelectedChargerId,
    fitBoundsTrigger,
    triggerFitBounds,
    sessionEvents,
    isDemoMode,
  } = useGridwatch();

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const openTicketChargerIds = useMemo(() => {
    const ids = new Set<number>();
    for (const t of tickets) {
      if ((t.status || "").toLowerCase() === "open" && t.charger?.id) {
        ids.add(t.charger.id);
      }
    }
    return ids;
  }, [tickets]);

  // Build normalized dropdown options from real dataset
  const stateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of chargers) set.add(normalizeStateName(c.state));
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [chargers]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of chargers) {
      if (
        networkFilters.state === "All" ||
        normalizeStateName(c.state) === networkFilters.state
      ) {
        set.add(normalizeCityName(c.city));
      }
    }
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [chargers, networkFilters.state]);

  const connectorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of chargers) set.add(normalizeConnectorType(c.connectorType));
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [chargers]);

  const operatorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of chargers) set.add(normalizeOperatorName(c.operator));
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [chargers]);

  const filteredChargers = useMemo(() => {
    const query = networkFilters.search.trim().toLowerCase();
    return chargers.filter((c) => {
      if (query) {
        const code = formatChargerCode(c.id).toLowerCase();
        const matchesQuery =
          c.stationName.toLowerCase().includes(query) ||
          normalizeCityName(c.city).toLowerCase().includes(query) ||
          normalizeOperatorName(c.operator).toLowerCase().includes(query) ||
          code.includes(query);
        if (!matchesQuery) return false;
      }
      if (
        networkFilters.state !== "All" &&
        normalizeStateName(c.state) !== networkFilters.state
      ) {
        return false;
      }
      if (
        networkFilters.city !== "All" &&
        normalizeCityName(c.city) !== networkFilters.city
      ) {
        return false;
      }
      if (
        networkFilters.status !== "All" &&
        normalizeChargerStatus(c.status) !== networkFilters.status
      ) {
        return false;
      }
      if (
        networkFilters.connector !== "All" &&
        normalizeConnectorType(c.connectorType) !== networkFilters.connector
      ) {
        return false;
      }
      if (
        networkFilters.operator !== "All" &&
        normalizeOperatorName(c.operator) !== networkFilters.operator
      ) {
        return false;
      }
      return true;
    });
  }, [chargers, networkFilters]);

  const invalidCoordCount = useMemo(
    () =>
      filteredChargers.filter(
        (c) => !isValidCoordinate(c.latitude, c.longitude),
      ).length,
    [filteredChargers],
  );

  const selectedCharger = useMemo(
    () => chargers.find((c) => c.id === selectedChargerId) ?? null,
    [chargers, selectedChargerId],
  );

  const selectedChargerTickets = useMemo(() => {
    if (!selectedCharger) return [];
    return tickets.filter((t) => t.charger?.id === selectedCharger.id);
  }, [tickets, selectedCharger]);

  const filteredOnline = filteredChargers.filter(
    (c) => normalizeChargerStatus(c.status) === "Online",
  ).length;
  const filteredOffline = filteredChargers.filter(
    (c) => normalizeChargerStatus(c.status) === "Offline",
  ).length;
  const filteredMaintenance = filteredChargers.filter(
    (c) => normalizeChargerStatus(c.status) === "Maintenance",
  ).length;

  const hasActiveFilters =
    networkFilters.search !== "" ||
    networkFilters.state !== "All" ||
    networkFilters.city !== "All" ||
    networkFilters.status !== "All" ||
    networkFilters.connector !== "All" ||
    networkFilters.operator !== "All";

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
      <TopBar />

      {/* Compact Network Status Strip */}
      <section
        aria-label="Network operational status"
        className="border-b border-[#D4DFE5] bg-white px-3 py-2 sm:px-5"
      >
        <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-[#4A626C]">Network</span>
              <span className="font-display text-base font-bold text-[#152C35] tabular-nums">
                {stats.total}
              </span>
              <span className="text-[#4A626C]">units</span>
            </div>

            <button
              type="button"
              onClick={() =>
                setNetworkFilters((prev) => ({
                  ...prev,
                  status: prev.status === "Online" ? "All" : "Online",
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold transition-colors ${
                networkFilters.status === "Online"
                  ? "bg-[#E5F4F2] ring-1 ring-[#007F73]"
                  : "hover:bg-[#F2F5F7]"
              }`}
            >
              <StatusSymbol status="Online" size={13} />
              <span className="font-display text-sm font-bold text-[#005F56] tabular-nums">
                {stats.online}
              </span>
              <span className="text-[#4A626C]">Online</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setNetworkFilters((prev) => ({
                  ...prev,
                  status: prev.status === "Offline" ? "All" : "Offline",
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold transition-colors ${
                networkFilters.status === "Offline"
                  ? "bg-[#FBEBEB] ring-1 ring-[#C74242]"
                  : "hover:bg-[#F2F5F7]"
              }`}
            >
              <StatusSymbol status="Offline" size={13} />
              <span className="font-display text-sm font-bold text-[#9E2B2B] tabular-nums">
                {stats.offline}
              </span>
              <span className="text-[#4A626C]">Offline</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setNetworkFilters((prev) => ({
                  ...prev,
                  status: prev.status === "Maintenance" ? "All" : "Maintenance",
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold transition-colors ${
                networkFilters.status === "Maintenance"
                  ? "bg-[#FDF5DF] ring-1 ring-[#AE7800]"
                  : "hover:bg-[#F2F5F7]"
              }`}
            >
              <StatusSymbol status="Maintenance" size={13} />
              <span className="font-display text-sm font-bold text-[#7D5500] tabular-nums">
                {stats.maintenance}
              </span>
              <span className="text-[#4A626C]">Maintenance</span>
            </button>

            <div className="hidden items-center gap-1.5 border-l border-[#D4DFE5] pl-4 sm:flex">
              <span className="text-[#4A626C]">Open Tickets</span>
              <Link
                href="/maintenance"
                className="font-display text-sm font-bold text-[#152C35] underline decoration-[#D4DFE5] underline-offset-4 hover:decoration-[#152C35] tabular-nums"
              >
                {analytics.totalOpenTickets}
              </Link>
            </div>

            <div className="hidden items-center gap-1.5 border-l border-[#D4DFE5] pl-4 lg:flex">
              <span className="text-[#4A626C]">Installed Capacity</span>
              <span className="font-display text-sm font-bold text-[#152C35] tabular-nums">
                {analytics.totalPower.toLocaleString()} kW
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {filteredChargers.length > 0 &&
              filteredOffline === 0 &&
              filteredMaintenance === 0 && (
                <span className="hidden rounded border border-[#A7DCD6] bg-[#E5F4F2] px-2.5 py-0.5 font-medium text-[#005F56] xl:inline-block">
                  All recorded chargers in this view are online.
                </span>
              )}

            {pollingState === "stale" && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded border border-[#EBD18D] bg-[#FDF5DF] px-2.5 py-0.5 font-semibold text-[#7D5500]"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Connection interrupted. Showing the last known state.
                <button
                  type="button"
                  onClick={() => refreshNow()}
                  className="ml-1 underline"
                >
                  Retry
                </button>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section
        aria-label="Network filters"
        className="border-b border-[#D4DFE5] bg-[#F2F5F7] px-3 py-2.5 sm:px-5"
      >
        <div className="mx-auto max-w-[1920px] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search input */}
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A626C]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search station, city, operator, or charger ID"
                placeholder="Search station, city, operator, CH-..."
                value={networkFilters.search}
                onChange={(e) =>
                  setNetworkFilters((prev) => ({
                    ...prev,
                    search: e.target.value,
                  }))
                }
                className="w-full rounded-md border border-[#B8C7D0] bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-[#152C35] placeholder:text-[#7A9099]"
              />
            </div>

            {/* Primary desktop filters */}
            <select
              aria-label="Filter by state"
              value={networkFilters.state}
              onChange={(e) =>
                setNetworkFilters((prev) => ({
                  ...prev,
                  state: e.target.value,
                  city: "All",
                }))
              }
              className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
            >
              {stateOptions.map((st) => (
                <option key={st} value={st}>
                  {st === "All" ? "All States" : st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={networkFilters.status}
              onChange={(e) =>
                setNetworkFilters((prev) => ({
                  ...prev,
                  status: e.target.value as "All" | ChargerStatus,
                }))
              }
              className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
            >
              <option value="All">All Statuses</option>
              <option value="Online">Online</option>
              <option value="Offline">Offline</option>
              <option value="Maintenance">Maintenance</option>
            </select>

            <button
              type="button"
              aria-expanded={filtersExpanded}
              onClick={() => setFiltersExpanded((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                filtersExpanded ||
                networkFilters.city !== "All" ||
                networkFilters.connector !== "All" ||
                networkFilters.operator !== "All"
                  ? "border-[#152C35] bg-[#152C35] text-white"
                  : "border-[#B8C7D0] bg-white text-[#152C35] hover:bg-[#E9EFF3]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>More Filters</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetNetworkFilters}
                className="inline-flex items-center gap-1 rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35] hover:bg-[#E9EFF3]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setViewMode("map");
                triggerFitBounds();
              }}
              disabled={filteredChargers.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35] hover:bg-[#E9EFF3] disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Fit to results</span>
            </button>

            <div className="ml-auto flex items-center gap-2">
              <span className="hidden text-xs font-medium text-[#4A626C] sm:inline tabular-nums">
                Showing {filteredChargers.length} of {chargers.length}
                {invalidCoordCount > 0
                  ? ` (${invalidCoordCount} missing coords)`
                  : ""}
              </span>

              {/* Map / Accessible List Toggle */}
              <div
                role="group"
                aria-label="Workspace view mode"
                className="inline-flex rounded-md border border-[#B8C7D0] bg-white p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "map"}
                  onClick={() => setViewMode("map")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
                    viewMode === "map"
                      ? "bg-[#152C35] text-white"
                      : "text-[#4A626C] hover:text-[#152C35]"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Map
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
                    viewMode === "list"
                      ? "bg-[#152C35] text-white"
                      : "text-[#4A626C] hover:text-[#152C35]"
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  List
                </button>
              </div>
            </div>
          </div>

          {/* Secondary Filter Row */}
          {filtersExpanded && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#D4DFE5] pt-2">
              <select
                aria-label="Filter by city"
                value={networkFilters.city}
                onChange={(e) =>
                  setNetworkFilters((prev) => ({
                    ...prev,
                    city: e.target.value,
                  }))
                }
                className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
              >
                {cityOptions.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct === "All" ? "All Cities" : ct}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by connector type"
                value={networkFilters.connector}
                onChange={(e) =>
                  setNetworkFilters((prev) => ({
                    ...prev,
                    connector: e.target.value,
                  }))
                }
                className="rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
              >
                {connectorOptions.map((conn) => (
                  <option key={conn} value={conn}>
                    {conn === "All" ? "All Connectors" : conn}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by operator"
                value={networkFilters.operator}
                onChange={(e) =>
                  setNetworkFilters((prev) => ({
                    ...prev,
                    operator: e.target.value,
                  }))
                }
                className="max-w-xs rounded-md border border-[#B8C7D0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#152C35]"
              >
                {operatorOptions.map((op) => (
                  <option key={op} value={op}>
                    {op === "All" ? "All Operators" : op}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Main Split Workspace: Map (dominant) + Contextual Asset Inspector */}
      <main className="relative flex flex-1 flex-col overflow-hidden lg:flex-row">
        {pollingState === "error" && chargers.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-md rounded-lg border border-[#F0BABA] bg-white p-6 text-center shadow-sm">
              <AlertTriangle
                className="mx-auto h-8 w-8 text-[#C74242]"
                aria-hidden="true"
              />
              <h1 className="mt-3 font-display text-xl font-bold text-[#152C35]">
                Unable to load charger network
              </h1>
              <p className="mt-2 text-sm text-[#4A626C]">
                {pollingError ||
                  "The Gridwatch API did not respond. Verify the backend server is running and reachable."}
              </p>
              <button
                type="button"
                onClick={() => refreshNow()}
                className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#FFD43B] px-4 py-2 text-sm font-bold text-[#152C35] hover:bg-[#F2C41F]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry connection
              </button>
            </div>
          </div>
        ) : isInitialLoading ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm font-medium text-[#4A626C]">
            Connecting to Gridwatch network...
          </div>
        ) : (
          <>
            {/* Dominant Map or Accessible List Area */}
            <div className="relative h-[calc(100dvh-11.5rem)] min-h-[420px] w-full lg:h-[calc(100dvh-7.25rem)] lg:flex-1">
              {viewMode === "map" ? (
                <>
                  <NetworkMap
                    chargers={filteredChargers}
                    openTicketChargerIds={openTicketChargerIds}
                    selectedChargerId={selectedChargerId}
                    onSelectCharger={(id) => setSelectedChargerId(id)}
                    fitBoundsTrigger={fitBoundsTrigger}
                    onSwitchToListFallback={() => setViewMode("list")}
                  />

                  {filteredChargers.length === 0 && (
                    <div className="pointer-events-auto absolute left-1/2 top-6 z-[450] -translate-x-1/2 rounded-md border border-[#D4DFE5] bg-white px-4 py-3 text-center shadow-md">
                      <p className="text-xs font-semibold text-[#152C35]">
                        No chargers match your active filters.
                      </p>
                      <button
                        type="button"
                        onClick={resetNetworkFilters}
                        className="mt-2 rounded bg-[#FFD43B] px-3 py-1 text-xs font-bold text-[#152C35]"
                      >
                        Reset Filters
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="gw-scroll h-full overflow-y-auto bg-[#F2F5F7] p-3 sm:p-5">
                  <div className="mx-auto max-w-5xl rounded-md border border-[#D4DFE5] bg-white">
                    <div className="flex items-center justify-between border-b border-[#D4DFE5] px-4 py-3">
                      <div>
                        <h1 className="font-display text-lg font-bold text-[#152C35]">
                          Network Asset List
                        </h1>
                        <p className="text-xs text-[#4A626C]">
                          {filteredChargers.length} matching chargers (
                          {filteredOnline} online, {filteredOffline} offline,{" "}
                          {filteredMaintenance} maintenance)
                        </p>
                      </div>
                    </div>

                    {filteredChargers.length === 0 ? (
                      <div className="p-8 text-center text-sm text-[#4A626C]">
                        No chargers match the selected filters.{" "}
                        <button
                          type="button"
                          onClick={resetNetworkFilters}
                          className="font-semibold text-[#152C35] underline"
                        >
                          Clear filters
                        </button>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#E6ECEF]">
                        {filteredChargers.slice(0, 200).map((c) => {
                          const isSelected = c.id === selectedChargerId;
                          const hasCoords = isValidCoordinate(
                            c.latitude,
                            c.longitude,
                          );
                          return (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedChargerId(c.id)}
                                className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F2F5F7] ${
                                  isSelected ? "bg-[#FDF5DF]/60" : ""
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-display text-xs font-bold text-[#152C35] tabular-nums">
                                      {formatChargerCode(c.id)}
                                    </span>
                                    <span className="truncate text-sm font-semibold text-[#152C35]">
                                      {c.stationName}
                                    </span>
                                    {!hasCoords && (
                                      <span className="rounded bg-[#E9EFF3] px-1.5 py-0.5 text-[10px] font-semibold text-[#4A626C]">
                                        No coords
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-xs text-[#4A626C]">
                                    {normalizeCityName(c.city)},{" "}
                                    {normalizeStateName(c.state)} ·{" "}
                                    {normalizeOperatorName(c.operator)} ·{" "}
                                    {normalizeConnectorType(c.connectorType)} ·{" "}
                                    {c.powerKw} kW
                                  </p>
                                </div>

                                <div className="shrink-0">
                                  <StatusBadge status={c.status} compact />
                                </div>
                              </button>
                            </li>
                          );
                        })}
                        {filteredChargers.length > 200 && (
                          <li className="px-4 py-3 text-center text-xs text-[#4A626C]">
                            Showing first 200 of {filteredChargers.length}{" "}
                            chargers. Narrow filters or open{" "}
                            <Link
                              href="/chargers"
                              className="font-semibold text-[#152C35] underline"
                            >
                              Assets
                            </Link>{" "}
                            for full paginated directory.
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Subtle Session-Observed Activity Ticker (only when real/demo events occurred in this session) */}
              {sessionEvents.length > 0 && !selectedCharger && viewMode === "map" && (
                <div className="pointer-events-auto absolute right-3 top-3 z-[400] hidden max-w-xs rounded-md border border-[#D4DFE5] bg-white/95 p-3 shadow-sm xl:block">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4A626C]">
                    Session Activity{" "}
                    {isDemoMode ? "(Demo Simulated)" : "(Confirmed)"}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {sessionEvents.slice(0, 3).map((ev) => (
                      <li
                        key={ev.id}
                        className="truncate text-xs text-[#152C35]"
                        title={ev.message}
                      >
                        • {ev.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Contextual Asset Inspector: Desktop side panel, Mobile bottom sheet */}
            {selectedCharger ? (
              <div className="fixed inset-x-0 bottom-0 z-[500] max-h-[75dvh] overflow-hidden rounded-t-xl border-t border-[#B8C7D0] bg-white shadow-2xl lg:static lg:z-auto lg:h-[calc(100dvh-7.25rem)] lg:max-h-none lg:w-[390px] lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:border-[#D4DFE5] lg:shadow-none">
                <AssetInspector
                  charger={selectedCharger}
                  tickets={selectedChargerTickets}
                  onClose={() => setSelectedChargerId(null)}
                />
              </div>
            ) : (
              <aside className="hidden w-[320px] shrink-0 border-l border-[#D4DFE5] bg-white p-5 lg:flex lg:flex-col lg:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#4A626C]">
                    Asset Inspector
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-bold text-[#152C35]">
                    Know what needs attention.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[#4A626C]">
                    Select any charger marker on the map (or switch to List) to
                    inspect its rated power, connector specification, recorded
                    status, and open maintenance tickets.
                  </p>

                  {analytics.totalOpenTickets > 0 && (
                    <div className="mt-5 rounded-md border border-[#EBD18D] bg-[#FDF5DF] p-3.5">
                      <p className="text-xs font-bold text-[#7D5500]">
                        {analytics.totalOpenTickets} open maintenance ticket
                        {analytics.totalOpenTickets === 1 ? "" : "s"}
                      </p>
                      <p className="mt-1 text-xs text-[#7D5500]">
                        Find the fault. Follow it through.
                      </p>
                      <Link
                        href="/maintenance"
                        className="mt-2.5 inline-block rounded bg-[#152C35] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22414E]"
                      >
                        Open Response Queue
                      </Link>
                    </div>
                  )}
                </div>

                <div className="border-t border-[#E6ECEF] pt-4 text-xs text-[#4A626C]">
                  {sessionEvents.length > 0 ? (
                    <div>
                      <p className="font-bold uppercase tracking-wider text-[#152C35]">
                        Session Log
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {sessionEvents.slice(0, 4).map((ev) => (
                          <li key={ev.id} className="leading-snug">
                            <span className="font-semibold text-[#152C35]">
                              {new Date(ev.timestamp).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>{" "}
                            · {ev.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p>
                      {isDemoMode
                        ? "Exploring in Demo Sandbox. Interactive changes stay local to this browser session."
                        : `Signed in. Changes persist directly to the operations database.`}
                    </p>
                  )}
                </div>
              </aside>
            )}
          </>
        )}
      </main>
    </div>
  );
}
