"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { ArrowRight, Zap } from "lucide-react";
import { StatusSymbol } from "@/components/GridwatchMarks";
import { TopBar } from "@/components/TopBar";
import {
  DEFAULT_NETWORK_FILTERS,
  useGridwatch,
} from "@/context/GridwatchContext";

export default function PerformancePage() {
  const router = useRouter();
  const {
    analytics,
    isInitialLoading,
    isDemoMode,
    hasDemoChanges,
    setNetworkFilters,
    triggerFitBounds,
  } = useGridwatch();

  const sortedStates = useMemo(
    () =>
      Object.entries(analytics.byState).sort(([, a], [, b]) => b - a),
    [analytics.byState],
  );
  const maxStateCount = Math.max(...sortedStates.map(([, c]) => c), 1);

  const sortedOperators = useMemo(
    () =>
      Object.entries(analytics.byOperator).sort(([, a], [, b]) => b - a),
    [analytics.byOperator],
  );
  const maxOperatorCount = Math.max(...sortedOperators.map(([, c]) => c), 1);

  const sortedConnectors = useMemo(
    () =>
      Object.entries(analytics.byConnector).sort(([, a], [, b]) => b - a),
    [analytics.byConnector],
  );
  const maxConnectorCount = Math.max(...sortedConnectors.map(([, c]) => c), 1);

  const openTicketCities = useMemo(
    () =>
      Object.entries(analytics.openTicketsByCity).sort(([, a], [, b]) => b - a),
    [analytics.openTicketsByCity],
  );

  const openTicketStates = useMemo(
    () =>
      Object.entries(analytics.openTicketsByState).sort(([, a], [, b]) => b - a),
    [analytics.openTicketsByState],
  );

  const totalUnits = analytics.totalChargers || 0;
  const onlinePct =
    totalUnits > 0
      ? Math.round((analytics.byStatus.Online / totalUnits) * 100)
      : 0;
  const offlinePct =
    totalUnits > 0
      ? Math.round((analytics.byStatus.Offline / totalUnits) * 100)
      : 0;
  const maintenancePct =
    totalUnits > 0
      ? Math.round((analytics.byStatus.Maintenance / totalUnits) * 100)
      : 0;

  function jumpToNetworkFilter(partial: Partial<typeof DEFAULT_NETWORK_FILTERS>) {
    setNetworkFilters({
      ...DEFAULT_NETWORK_FILTERS,
      ...partial,
    });
    triggerFitBounds();
    router.push("/");
  }

  const powerTiers = [
    {
      label: "< 22 kW (AC Slow / Level 2)",
      count: analytics.powerDistribution.under22Kw,
    },
    {
      label: "22–49 kW (Mid-Power DC / AC Fast)",
      count: analytics.powerDistribution.from22To49Kw,
    },
    {
      label: "50–149 kW (DC Fast)",
      count: analytics.powerDistribution.from50To149Kw,
    },
    {
      label: "150+ kW (Ultra-Fast DC)",
      count: analytics.powerDistribution.kw150Plus,
    },
  ];
  const maxTierCount = Math.max(...powerTiers.map((t) => t.count), 1);

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
      <TopBar />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6">
        <div className="border-b border-[#D4DFE5] pb-4">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#152C35] sm:text-3xl">
            Network Performance & Infrastructure Intelligence
          </h1>
          <p className="mt-1 text-sm text-[#4A626C]">
            Geographic distribution, installed rated charging capacity (kW),
            connector inventory, and current recorded availability. Select any
            state, operator, or connector to filter the live map.
          </p>
        </div>

        {isDemoMode && hasDemoChanges && (
          <div className="mt-4 rounded-md border border-[#EBD18D] bg-[#FDF5DF] px-4 py-2.5 text-xs text-[#7D5500]">
            Counts reflect your current demo session overrides layered on the
            registered database inventory.
          </div>
        )}

        {isInitialLoading ? (
          <div className="mt-6 rounded-md border border-[#D4DFE5] bg-white p-12 text-center text-sm text-[#4A626C]">
            Calculating infrastructure intelligence...
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Recorded Status Snapshot & Installed Capacity */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <section className="rounded-md border border-[#D4DFE5] bg-white p-5 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#152C35]">
                      Current Recorded Availability
                    </h2>
                    <p className="text-xs text-[#4A626C]">
                      Point-in-time snapshot of recorded statuses across{" "}
                      {totalUnits} registered chargers (not historical uptime).
                    </p>
                  </div>
                  <span className="font-display text-2xl font-bold text-[#007F73] tabular-nums">
                    {onlinePct}% online
                  </span>
                </div>

                {/* Proportional Segmented Bar */}
                <div
                  aria-label="Current recorded status distribution bar"
                  className="mt-4 flex h-3.5 w-full overflow-hidden rounded bg-[#E9EFF3]"
                >
                  {analytics.byStatus.Online > 0 && (
                    <div
                      style={{
                        width: `${(analytics.byStatus.Online / totalUnits) * 100}%`,
                      }}
                      className="bg-[#007F73]"
                      title={`Online: ${analytics.byStatus.Online}`}
                    />
                  )}
                  {analytics.byStatus.Offline > 0 && (
                    <div
                      style={{
                        width: `${(analytics.byStatus.Offline / totalUnits) * 100}%`,
                      }}
                      className="bg-[#C74242]"
                      title={`Offline: ${analytics.byStatus.Offline}`}
                    />
                  )}
                  {analytics.byStatus.Maintenance > 0 && (
                    <div
                      style={{
                        width: `${(analytics.byStatus.Maintenance / totalUnits) * 100}%`,
                      }}
                      className="bg-[#AE7800]"
                      title={`Maintenance: ${analytics.byStatus.Maintenance}`}
                    />
                  )}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => jumpToNetworkFilter({ status: "Online" })}
                    className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3 text-left transition-colors hover:border-[#007F73]"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#005F56]">
                      <StatusSymbol status="Online" size={13} />
                      Online
                    </div>
                    <p className="mt-1 font-display text-2xl font-bold text-[#152C35] tabular-nums">
                      {analytics.byStatus.Online}
                    </p>
                    <p className="text-[11px] text-[#4A626C] tabular-nums">
                      {onlinePct}% of fleet
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => jumpToNetworkFilter({ status: "Offline" })}
                    className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3 text-left transition-colors hover:border-[#C74242]"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9E2B2B]">
                      <StatusSymbol status="Offline" size={13} />
                      Offline
                    </div>
                    <p className="mt-1 font-display text-2xl font-bold text-[#152C35] tabular-nums">
                      {analytics.byStatus.Offline}
                    </p>
                    <p className="text-[11px] text-[#4A626C] tabular-nums">
                      {offlinePct}% of fleet
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      jumpToNetworkFilter({ status: "Maintenance" })
                    }
                    className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3 text-left transition-colors hover:border-[#AE7800]"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#7D5500]">
                      <StatusSymbol status="Maintenance" size={13} />
                      Maintenance
                    </div>
                    <p className="mt-1 font-display text-2xl font-bold text-[#152C35] tabular-nums">
                      {analytics.byStatus.Maintenance}
                    </p>
                    <p className="text-[11px] text-[#4A626C] tabular-nums">
                      {maintenancePct}% of fleet
                    </p>
                  </button>
                </div>
              </section>

              {/* Installed Capacity Distribution */}
              <section className="rounded-md border border-[#D4DFE5] bg-white p-5 lg:col-span-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#152C35]">
                      Installed Rated Capacity
                    </h2>
                    <p className="text-xs text-[#4A626C]">
                      Nameplate charger capacity in kW (not energy delivered in
                      kWh).
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 font-display text-2xl font-bold text-[#152C35] tabular-nums">
                      <Zap
                        className="h-5 w-5 text-[#AE7800]"
                        aria-hidden="true"
                      />
                      {analytics.totalPower.toLocaleString()} kW
                    </span>
                    <p className="whitespace-nowrap text-[11px] text-[#4A626C] tabular-nums">
                      {analytics.fastChargers} DC fast (≥50 kW) ·{" "}
                      {analytics.slowChargers} &lt;50 kW
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {powerTiers.map((tier) => (
                    <div key={tier.label}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-[#152C35]">
                          {tier.label}
                        </span>
                        <span className="font-display font-bold text-[#152C35] tabular-nums">
                          {tier.count}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded bg-[#E9EFF3]">
                        <div
                          className="h-full rounded bg-[#152C35]"
                          style={{
                            width: `${(tier.count / maxTierCount) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* States & Operators Ranked Breakdowns */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* By State */}
              <section className="rounded-md border border-[#D4DFE5] bg-white p-5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#152C35]">
                      Registered Chargers by State
                    </h2>
                    <p className="text-xs text-[#4A626C]">
                      Click a state row to filter the Network map.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#4A626C] tabular-nums">
                    {sortedStates.length} regions
                  </span>
                </div>

                <div className="gw-scroll mt-4 max-h-[340px] space-y-2 overflow-y-auto pr-1">
                  {sortedStates.map(([state, count]) => {
                    const kw = analytics.powerByState[state] || 0;
                    return (
                      <button
                        key={state}
                        type="button"
                        onClick={() => jumpToNetworkFilter({ state })}
                        className="group block w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-[#F2F5F7]"
                      >
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-[#152C35]">
                            {state}
                            <ArrowRight
                              className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="font-display font-bold text-[#152C35] tabular-nums">
                            {count}{" "}
                            <span className="font-sans text-[11px] font-normal text-[#4A626C]">
                              ({kw.toLocaleString()} kW)
                            </span>
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded bg-[#E9EFF3]">
                          <div
                            className="h-full rounded bg-[#007F73]"
                            style={{
                              width: `${(count / maxStateCount) * 100}%`,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* By Operator */}
              <section className="rounded-md border border-[#D4DFE5] bg-white p-5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#152C35]">
                      Registered Chargers by Operator
                    </h2>
                    <p className="text-xs text-[#4A626C]">
                      Click an operator row to inspect their units on the map.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#4A626C] tabular-nums">
                    {sortedOperators.length} operators
                  </span>
                </div>

                <div className="gw-scroll mt-4 max-h-[340px] space-y-2 overflow-y-auto pr-1">
                  {sortedOperators.map(([operator, count]) => (
                    <button
                      key={operator}
                      type="button"
                      onClick={() => jumpToNetworkFilter({ operator })}
                      className="group block w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-[#F2F5F7]"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[#152C35]">
                          <span className="truncate">{operator}</span>
                          <ArrowRight
                            className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="shrink-0 font-display font-bold text-[#152C35] tabular-nums">
                          {count}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded bg-[#E9EFF3]">
                        <div
                          className="h-full rounded bg-[#152C35]"
                          style={{
                            width: `${(count / maxOperatorCount) * 100}%`,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>

            {/* Connectors & Unresolved Ticket Concentrations */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Connector Types */}
              <section className="rounded-md border border-[#D4DFE5] bg-white p-5">
                <h2 className="font-display text-lg font-bold text-[#152C35]">
                  Connector Types Inventory
                </h2>
                <p className="text-xs text-[#4A626C]">
                  Click a connector type to filter the geographic map.
                </p>

                <div className="mt-4 space-y-2.5">
                  {sortedConnectors.map(([connector, count]) => (
                    <button
                      key={connector}
                      type="button"
                      onClick={() => jumpToNetworkFilter({ connector })}
                      className="group block w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-[#F2F5F7]"
                    >
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#152C35]">
                          {connector}
                        </span>
                        <span className="font-display font-bold text-[#152C35] tabular-nums">
                          {count} (
                          {totalUnits > 0
                            ? Math.round((count / totalUnits) * 100)
                            : 0}
                          %)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded bg-[#E9EFF3]">
                        <div
                          className="h-full rounded bg-[#AE7800]"
                          style={{
                            width: `${(count / maxConnectorCount) * 100}%`,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Locations with Unresolved Tickets */}
              <section className="rounded-md border border-[#D4DFE5] bg-white p-5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#152C35]">
                      Unresolved Maintenance Concentration
                    </h2>
                    <p className="text-xs text-[#4A626C]">
                      Locations with open maintenance tickets currently awaiting
                      resolution.
                    </p>
                  </div>
                  <span className="font-display text-base font-bold text-[#AE7800] tabular-nums">
                    {analytics.totalOpenTickets} open
                  </span>
                </div>

                {openTicketCities.length === 0 ? (
                  <div className="mt-4 rounded-md border border-[#A7DCD6] bg-[#E5F4F2] p-4 text-xs font-medium text-[#005F56]">
                    No unresolved maintenance tickets recorded across any
                    location.
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#4A626C]">
                        By City
                      </p>
                      <table className="mt-1.5 w-full text-left text-xs">
                        <tbody className="divide-y divide-[#E6ECEF]">
                          {openTicketCities.slice(0, 8).map(([loc, count]) => (
                            <tr key={loc}>
                              <td className="py-2 font-semibold text-[#152C35]">
                                {loc}
                              </td>
                              <td className="py-2 text-right font-display font-bold text-[#AE7800] tabular-nums">
                                {count} open
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#4A626C]">
                        By State
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {openTicketStates.map(([st, count]) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => jumpToNetworkFilter({ state: st })}
                            className="inline-flex items-center gap-1.5 rounded border border-[#EBD18D] bg-[#FDF5DF] px-2.5 py-1 text-xs font-semibold text-[#7D5500] hover:bg-[#F9E8B8]"
                          >
                            <span>{st}</span>
                            <span className="font-display font-bold tabular-nums">
                              {count}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
