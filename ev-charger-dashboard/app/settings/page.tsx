"use client";

import Link from "next/link";
import { Lock, RefreshCw } from "lucide-react";
import { API_BASE_URL } from "@/app/config";
import { TopBar } from "@/components/TopBar";
import { useGridwatch } from "@/context/GridwatchContext";

export default function SettingsPage() {
  const {
    authSession,
    stats,
    stations,
    pollingState,
    lastSuccessfulAt,
    refreshNow,
  } = useGridwatch();

  const isAdmin = authSession?.user?.role === "Admin";

  return (
    <div className="flex min-h-dvh flex-col bg-[#F2F5F7]">
      <TopBar />

      <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-6 sm:px-6">
        {!authSession || !isAdmin ? (
          <div className="mx-auto mt-10 max-w-lg rounded-md border border-[#D4DFE5] bg-white p-8 text-center">
            <Lock
              className="mx-auto h-8 w-8 text-[#AE7800]"
              aria-hidden="true"
            />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#152C35]">
              Administrator Authorization Required
            </h1>
            <p className="mt-2 text-sm text-[#4A626C]">
              System configuration and diagnostics are restricted to
              authenticated Administrator accounts.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href="/"
                className="rounded-md border border-[#B8C7D0] bg-white px-4 py-2 text-xs font-semibold text-[#152C35] hover:bg-[#F2F5F7]"
              >
                Return to Network Map
              </Link>
              <Link
                href="/login"
                className="rounded-md bg-[#FFD43B] px-4 py-2 text-xs font-bold text-[#152C35] hover:bg-[#F2C41F]"
              >
                Operator Sign In
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="border-b border-[#D4DFE5] pb-4">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#152C35] sm:text-3xl">
                System Configuration & Diagnostics
              </h1>
              <p className="mt-1 text-sm text-[#4A626C]">
                Runtime connectivity, polling behavior, and access boundary
                status for Gridwatch.
              </p>
            </div>

            <section className="rounded-md border border-[#D4DFE5] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#152C35]">
                  Live Telemetry & API Connection
                </h2>
                <button
                  type="button"
                  onClick={() => refreshNow()}
                  className="inline-flex items-center gap-1.5 rounded border border-[#B8C7D0] bg-white px-3 py-1.5 text-xs font-semibold text-[#152C35] hover:bg-[#F2F5F7]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Poll Now
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3">
                  <dt className="text-[#4A626C]">API Endpoint</dt>
                  <dd className="mt-1 truncate font-mono font-semibold text-[#152C35]">
                    {API_BASE_URL}
                  </dd>
                </div>
                <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3">
                  <dt className="text-[#4A626C]">Polling State</dt>
                  <dd className="mt-1 font-display text-sm font-bold uppercase text-[#152C35]">
                    {pollingState} (5s visible-tab)
                  </dd>
                </div>
                <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3">
                  <dt className="text-[#4A626C]">Last Successful Sync</dt>
                  <dd className="mt-1 font-semibold text-[#152C35] tabular-nums">
                    {lastSuccessfulAt
                      ? lastSuccessfulAt.toLocaleTimeString()
                      : "Pending"}
                  </dd>
                </div>
                <div className="rounded-md border border-[#D4DFE5] bg-[#F2F5F7] p-3">
                  <dt className="text-[#4A626C]">Registered Inventory</dt>
                  <dd className="mt-1 font-display text-sm font-bold text-[#152C35] tabular-nums">
                    {stats.total} chargers · {stations.length} stations
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-md border border-[#D4DFE5] bg-white p-5">
              <h2 className="font-display text-lg font-bold text-[#152C35]">
                Server-Enforced Security Boundaries
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-[#4A626C]">
                <li>
                  • Public demo visitors have read-only API access; write
                  operations in Demo mode stay isolated in browser{" "}
                  <code>sessionStorage</code>.
                </li>
                <li>
                  • Charger status mutations and maintenance ticket actions
                  require a signed HMAC-SHA256 Bearer token for an{" "}
                  <code>Active</code> Admin or Employee account.
                </li>
                <li>
                  • User management endpoints (<code>GET /users</code>,{" "}
                  <code>POST /users</code>, <code>PUT /users/:id/status</code>)
                  require the <code>Admin</code> role on the server.
                </li>
                <li>
                  • Infrastructure configuration (database URL, token secret,
                  CORS origins, TypeORM sync) is managed via backend environment
                  variables.
                </li>
              </ul>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
