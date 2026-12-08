"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  ChevronDown,
  Info,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  RefreshCw,
  RotateCcw,
  Server,
  Settings,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useGridwatch } from "@/context/GridwatchContext";
import { AboutDialog } from "./AboutDialog";
import { GridwatchLogo } from "./GridwatchMarks";

const PRIMARY_NAV = [
  { href: "/", label: "Network", icon: MapIcon },
  { href: "/chargers", label: "Assets", icon: Server },
  { href: "/maintenance", label: "Maintenance", icon: Wrench },
  { href: "/analytics", label: "Performance", icon: Activity },
];

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    authSession,
    isDemoMode,
    hasDemoChanges,
    resetDemoSandbox,
    signOut,
    pollingState,
    lastSuccessfulAt,
    refreshNow,
    tickets,
  } = useGridwatch();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  const isAdmin = authSession?.user?.role === "Admin";
  const openTicketsCount = tickets.filter(
    (t) => (t.status || "").toLowerCase() === "open",
  ).length;

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/chargers") {
      return pathname === "/chargers" || pathname === "/stations";
    }
    return pathname.startsWith(href);
  };

  const formattedLastSync = lastSuccessfulAt
    ? lastSuccessfulAt.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  const pollingLabel =
    pollingState === "live"
      ? `Synced ${formattedLastSync ?? ""}`
      : pollingState === "refreshing"
        ? "Syncing..."
        : pollingState === "stale"
          ? `Stale (${formattedLastSync ?? "offline"})`
          : pollingState === "error"
            ? "API unreachable"
            : "Connecting...";

  const pollingDotClass =
    pollingState === "live"
      ? "bg-[#007F73]"
      : pollingState === "refreshing"
        ? "bg-[#FFD43B] animate-pulse"
        : pollingState === "stale"
          ? "bg-[#AE7800]"
          : pollingState === "error"
            ? "bg-[#C74242]"
            : "bg-[#B8C7D0]";

  return (
    <>
      <header className="dark-surface sticky top-0 z-40 border-b border-[#22414E] bg-[#152C35] text-white">
        <div className="mx-auto flex h-14 max-w-[1920px] items-center justify-between gap-3 px-3 sm:px-5">
          {/* Brand */}
          <div className="flex items-center gap-5">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-md py-1 pr-2 transition-colors hover:bg-[#1E3B47]"
            >
              <GridwatchLogo size={30} />
              <div className="leading-none">
                <span className="font-display block text-base font-bold tracking-tight text-white">
                  GRIDWATCH
                </span>
                <span className="hidden text-[10px] font-medium tracking-wide text-[#A6BCC6] sm:block">
                  EV Charging Network Operations
                </span>
              </div>
            </Link>

            {/* Desktop Primary Navigation */}
            <nav
              aria-label="Primary"
              className="hidden items-center gap-1 md:flex"
            >
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[#FFD43B] text-[#152C35]"
                        : "text-[#D4DFE5] hover:bg-[#22414E] hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.href === "/maintenance" && openTicketsCount > 0 && (
                      <span
                        className={`ml-0.5 rounded px-1.5 py-0.5 font-display text-[11px] font-bold tabular-nums leading-none ${
                          active
                            ? "bg-[#152C35] text-[#FFD43B]"
                            : "bg-[#AE7800] text-white"
                        }`}
                      >
                        {openTicketsCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Operational Status & Session Controls */}
          <div className="flex items-center gap-2">
            {/* Live / Stale Polling Indicator */}
            <button
              type="button"
              onClick={() => refreshNow()}
              title="Refresh network snapshot now"
              className="hidden items-center gap-2 rounded-md border border-[#2B4B59] bg-[#1C3742] px-2.5 py-1.5 text-xs font-medium text-[#D4DFE5] transition-colors hover:border-[#4A7080] hover:text-white lg:flex"
            >
              <span className={`h-2 w-2 rounded-full ${pollingDotClass}`} />
              <span className="tabular-nums">{pollingLabel}</span>
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#A6BCC6] ${
                  pollingState === "refreshing" ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {/* Demo Sandbox Pill or Authenticated User */}
            {isDemoMode ? (
              <div className="flex items-center gap-1.5">
                <span
                  className="hidden items-center gap-1.5 rounded-md border border-[#FFD43B]/40 bg-[#22414E] px-2.5 py-1 text-xs font-semibold text-[#FFD43B] sm:inline-flex"
                  title="Writes are isolated to this browser session and do not alter the shared database"
                >
                  Demo Sandbox
                </span>
                {hasDemoChanges && (
                  <button
                    type="button"
                    onClick={resetDemoSandbox}
                    title="Discard simulated demo changes"
                    className="inline-flex items-center gap-1 rounded-md border border-[#2B4B59] bg-[#1C3742] px-2 py-1 text-xs font-semibold text-[#D4DFE5] hover:bg-[#22414E] hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Reset Demo</span>
                  </button>
                )}
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#FFD43B] px-3 py-1.5 text-xs font-bold text-[#152C35] transition-colors hover:bg-[#F2C41F]"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Operator Sign In</span>
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <div className="relative hidden md:block">
                    <button
                      type="button"
                      aria-expanded={adminMenuOpen}
                      aria-haspopup="menu"
                      onClick={() => setAdminMenuOpen((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        pathname === "/users" || pathname === "/settings"
                          ? "border-[#FFD43B] bg-[#22414E] text-[#FFD43B]"
                          : "border-[#2B4B59] bg-[#1C3742] text-[#D4DFE5] hover:text-white"
                      }`}
                    >
                      <span>Admin</span>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    {adminMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-1.5 w-44 rounded-md border border-[#D4DFE5] bg-white py-1 text-[#152C35] shadow-lg"
                      >
                        <Link
                          href="/users"
                          role="menuitem"
                          onClick={() => setAdminMenuOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-semibold hover:bg-[#F2F5F7]"
                        >
                          <Users className="h-3.5 w-3.5 text-[#4A626C]" aria-hidden="true" />
                          <span>Users & Roles</span>
                        </Link>
                        <Link
                          href="/settings"
                          role="menuitem"
                          onClick={() => setAdminMenuOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-semibold hover:bg-[#F2F5F7]"
                        >
                          <Settings className="h-3.5 w-3.5 text-[#4A626C]" aria-hidden="true" />
                          <span>Network Settings</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                <div className="hidden items-center gap-2 rounded-md border border-[#2B4B59] bg-[#1C3742] px-2.5 py-1 sm:flex">
                  <span className="max-w-[130px] truncate text-xs font-semibold text-white">
                    {authSession?.user?.name || authSession?.user?.email}
                  </span>
                  <span className="rounded bg-[#007F73] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    {authSession?.user?.role}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    router.push("/");
                  }}
                  title="Sign out to Demo Sandbox"
                  className="inline-flex items-center gap-1 rounded-md border border-[#2B4B59] bg-[#1C3742] px-2.5 py-1.5 text-xs font-semibold text-[#D4DFE5] hover:bg-[#22414E] hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            )}

            {/* About button */}
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              aria-label="About Gridwatch and architecture"
              title="About Gridwatch"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2B4B59] bg-[#1C3742] text-[#D4DFE5] hover:bg-[#22414E] hover:text-white"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2B4B59] bg-[#1C3742] text-white md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile"
            className="border-t border-[#22414E] bg-[#152C35] px-3 py-3 md:hidden"
          >
            <div className="space-y-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-md px-3 py-2 text-sm font-semibold ${
                      active
                        ? "bg-[#FFD43B] text-[#152C35]"
                        : "text-[#D4DFE5] hover:bg-[#22414E]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.href === "/maintenance" && openTicketsCount > 0 && (
                      <span className="rounded bg-[#AE7800] px-1.5 py-0.5 font-display text-xs font-bold text-white tabular-nums">
                        {openTicketsCount}
                      </span>
                    )}
                  </Link>
                );
              })}

              {isAdmin && (
                <div className="mt-2 border-t border-[#22414E] pt-2">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#A6BCC6]">
                    Administration
                  </p>
                  <Link
                    href="/users"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-[#D4DFE5] hover:bg-[#22414E]"
                  >
                    <Users className="h-4 w-4" aria-hidden="true" />
                    Users & Roles
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-[#D4DFE5] hover:bg-[#22414E]"
                  >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                    Network Settings
                  </Link>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#22414E] pt-3 text-xs text-[#A6BCC6]">
              <span className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${pollingDotClass}`} />
                <span className="tabular-nums">{pollingLabel}</span>
              </span>
              <button
                type="button"
                onClick={() => refreshNow()}
                className="rounded border border-[#2B4B59] px-2 py-1 text-xs font-semibold text-white"
              >
                Refresh
              </button>
            </div>
          </nav>
        )}
      </header>

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </>
  );
}
