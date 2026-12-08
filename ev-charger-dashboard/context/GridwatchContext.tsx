"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiRequest, ApiError } from "@/lib/api";
import {
  buildStationSummaries,
  computeAnalyticsFromData,
  computeStats,
  formatChargerCode,
  formatTicketCode,
} from "@/lib/normalization";
import type {
  AnalyticsSummary,
  AuthSession,
  Charger,
  ChargerStats,
  ChargerStatus,
  MaintenanceTicket,
  NetworkFilters,
  PollingState,
  SessionEvent,
  StationSummary,
  TicketPriority,
} from "@/lib/types";

const AUTH_STORAGE_KEY = "gridwatch_auth_session_v1";
const DEMO_STORAGE_KEY = "gridwatch_demo_sandbox_v1";
const POLL_INTERVAL_MS = 5000;

interface DemoOverrides {
  chargerStatuses: Record<number, ChargerStatus>;
  createdTickets: MaintenanceTicket[];
  resolvedTicketIds: number[];
  nextDemoTicketId: number;
}

const EMPTY_DEMO_OVERRIDES: DemoOverrides = {
  chargerStatuses: {},
  createdTickets: [],
  resolvedTicketIds: [],
  nextDemoTicketId: -1,
};

export const DEFAULT_NETWORK_FILTERS: NetworkFilters = {
  search: "",
  state: "All",
  city: "All",
  status: "All",
  connector: "All",
  operator: "All",
};

interface MutationResult {
  ok: boolean;
  simulated: boolean;
  message: string;
}

interface GridwatchContextValue {
  chargers: Charger[];
  tickets: MaintenanceTicket[];
  stations: StationSummary[];
  stats: ChargerStats;
  analytics: AnalyticsSummary;
  pollingState: PollingState;
  pollingError: string | null;
  lastSuccessfulAt: Date | null;
  isInitialLoading: boolean;
  refreshNow: () => Promise<void>;

  // Auth & Demo Sandbox
  authSession: AuthSession | null;
  isDemoMode: boolean;
  hasDemoChanges: boolean;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  signOut: () => void;
  resetDemoSandbox: () => void;

  // Operational Mutations
  updateChargerStatus: (chargerId: number, status: ChargerStatus) => Promise<MutationResult>;
  createMaintenanceTicket: (
    chargerId: number,
    issue: string,
    priority: TicketPriority,
  ) => Promise<MutationResult>;
  resolveMaintenanceTicket: (ticketId: number) => Promise<MutationResult>;

  // Cross-view selection, filtering & session-observed events
  networkFilters: NetworkFilters;
  setNetworkFilters: React.Dispatch<React.SetStateAction<NetworkFilters>>;
  resetNetworkFilters: () => void;
  selectedChargerId: number | null;
  setSelectedChargerId: (id: number | null) => void;
  fitBoundsTrigger: number;
  triggerFitBounds: () => void;
  sessionEvents: SessionEvent[];
}

const GridwatchContext = createContext<GridwatchContextValue | null>(null);

function readStoredAuth(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readDemoOverrides(): DemoOverrides {
  if (typeof window === "undefined") return EMPTY_DEMO_OVERRIDES;
  try {
    const raw = sessionStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return EMPTY_DEMO_OVERRIDES;
    const parsed = JSON.parse(raw) as DemoOverrides;
    return {
      chargerStatuses: parsed.chargerStatuses || {},
      createdTickets: Array.isArray(parsed.createdTickets)
        ? parsed.createdTickets
        : [],
      resolvedTicketIds: Array.isArray(parsed.resolvedTicketIds)
        ? parsed.resolvedTicketIds
        : [],
      nextDemoTicketId:
        typeof parsed.nextDemoTicketId === "number"
          ? parsed.nextDemoTicketId
          : -1,
    };
  } catch {
    return EMPTY_DEMO_OVERRIDES;
  }
}

export function GridwatchProvider({ children }: { children: React.ReactNode }) {
  const [rawChargers, setRawChargers] = useState<Charger[]>([]);
  const [rawTickets, setRawTickets] = useState<MaintenanceTicket[]>([]);
  const [pollingState, setPollingState] = useState<PollingState>("connecting");
  const [pollingError, setPollingError] = useState<string | null>(null);
  const [lastSuccessfulAt, setLastSuccessfulAt] = useState<Date | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [demoOverrides, setDemoOverrides] = useState<DemoOverrides>(
    EMPTY_DEMO_OVERRIDES,
  );
  const [sessionEvents, setSessionEvents] = useState<SessionEvent[]>([]);

  const [networkFilters, setNetworkFilters] = useState<NetworkFilters>(
    DEFAULT_NETWORK_FILTERS,
  );
  const [selectedChargerId, setSelectedChargerId] = useState<number | null>(
    null,
  );
  const [fitBoundsTrigger, setFitBoundsTrigger] = useState(0);

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const hasLoadedRef = useRef(false);

  // Hydrate auth & demo sandbox on mount and validate stored session against backend
  useEffect(() => {
    let active = true;
    const stored = readStoredAuth();
    const storedDemo = readDemoOverrides();

    Promise.resolve().then(() => {
      if (!active) return;
      setDemoOverrides(storedDemo);
      if (stored) {
        setAuthSession(stored);
      }
    });

    if (stored) {
      apiRequest<{ user: AuthSession["user"] }>("/auth/me", {
        token: stored.token,
      })
        .then((res) => {
          if (!active) return;
          const refreshed: AuthSession = {
            token: stored.token,
            user: res.user,
          };
          setAuthSession(refreshed);
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(refreshed));
        })
        .catch((err) => {
          if (!active) return;
          if (
            err instanceof ApiError &&
            (err.status === 401 || err.status === 403)
          ) {
            localStorage.removeItem(AUTH_STORAGE_KEY);
            setAuthSession(null);
          }
        });
    }

    return () => {
      active = false;
    };
  }, []);

  const persistDemoOverrides = useCallback((next: DemoOverrides) => {
    setDemoOverrides(next);
    try {
      sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const appendSessionEvent = useCallback(
    (
      message: string,
      kind: SessionEvent["kind"],
      simulated: boolean,
    ) => {
      const event: SessionEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        message,
        kind,
        simulated,
      };
      setSessionEvents((prev) => [event, ...prev].slice(0, 20));
    },
    [],
  );

  const fetchNetworkSnapshot = useCallback(async () => {
    if (inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setPollingState((prev) =>
      hasLoadedRef.current ? "refreshing" : prev === "error" ? "connecting" : prev,
    );

    try {
      const [chargersData, ticketsData] = await Promise.all([
        apiRequest<Charger[]>("/chargers", { signal: controller.signal }),
        apiRequest<MaintenanceTicket[]>("/maintenance", {
          signal: controller.signal,
        }),
      ]);

      setRawChargers(Array.isArray(chargersData) ? chargersData : []);
      setRawTickets(Array.isArray(ticketsData) ? ticketsData : []);
      setLastSuccessfulAt(new Date());
      setPollingError(null);
      setPollingState("live");
      hasLoadedRef.current = true;
      setHasLoadedOnce(true);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : "Unable to reach the Gridwatch API.";
      setPollingError(message);
      setPollingState(hasLoadedRef.current ? "stale" : "error");
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  // Controlled 5s polling that pauses when hidden and cleans up on unmount
  useEffect(() => {
    fetchNetworkSnapshot();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchNetworkSnapshot();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchNetworkSnapshot();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      abortControllerRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [fetchNetworkSnapshot]);

  const isDemoMode = authSession === null;

  // Apply isolated demo session overrides ONLY in Demo mode
  const chargers = useMemo(() => {
    if (!isDemoMode) {
      return rawChargers;
    }
    const statusMap = demoOverrides.chargerStatuses;
    if (Object.keys(statusMap).length === 0) {
      return rawChargers;
    }
    return rawChargers.map((charger) => {
      const override = statusMap[charger.id];
      return override ? { ...charger, status: override } : charger;
    });
  }, [isDemoMode, rawChargers, demoOverrides.chargerStatuses]);

  const tickets = useMemo(() => {
    if (!isDemoMode) {
      return rawTickets;
    }
    const resolvedSet = new Set(demoOverrides.resolvedTicketIds);
    const mergedExisting = rawTickets.map((ticket) => {
      const updatedStatus = resolvedSet.has(ticket.id)
        ? "Resolved"
        : ticket.status;
      const chargerOverride =
        ticket.charger && demoOverrides.chargerStatuses[ticket.charger.id];
      return {
        ...ticket,
        status: updatedStatus,
        isDemoSimulated: resolvedSet.has(ticket.id),
        charger: chargerOverride
          ? { ...ticket.charger, status: chargerOverride }
          : ticket.charger,
      };
    });

    const created = demoOverrides.createdTickets.map((ticket) => {
      const updatedStatus = resolvedSet.has(ticket.id)
        ? "Resolved"
        : ticket.status;
      const chargerOverride =
        ticket.charger && demoOverrides.chargerStatuses[ticket.charger.id];
      return {
        ...ticket,
        status: updatedStatus,
        isDemoSimulated: true,
        charger: chargerOverride
          ? { ...ticket.charger, status: chargerOverride }
          : ticket.charger,
      };
    });

    return [...created, ...mergedExisting];
  }, [
    isDemoMode,
    rawTickets,
    demoOverrides.createdTickets,
    demoOverrides.resolvedTicketIds,
    demoOverrides.chargerStatuses,
  ]);

  const stations = useMemo(() => buildStationSummaries(chargers), [chargers]);
  const stats = useMemo(() => computeStats(chargers), [chargers]);
  const analytics = useMemo(
    () => computeAnalyticsFromData(chargers, tickets),
    [chargers, tickets],
  );

  const hasDemoChanges = useMemo(() => {
    return (
      Object.keys(demoOverrides.chargerStatuses).length > 0 ||
      demoOverrides.createdTickets.length > 0 ||
      demoOverrides.resolvedTicketIds.length > 0
    );
  }, [demoOverrides]);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const res = await apiRequest<{
        success: boolean;
        message?: string;
        token?: string;
        user?: AuthSession["user"];
      }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });

      if (!res.success || !res.token || !res.user) {
        return {
          ok: false,
          message: res.message || "Invalid email or password.",
        };
      }

      const session: AuthSession = {
        token: res.token,
        user: res.user,
      };
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
      setAuthSession(session);
      await fetchNetworkSnapshot();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "Unable to connect to the authentication service.",
      };
    }
  }, [fetchNetworkSnapshot]);

  const signOut = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuthSession(null);
  }, []);

  const resetDemoSandbox = useCallback(() => {
    persistDemoOverrides(EMPTY_DEMO_OVERRIDES);
    setSessionEvents((prev) => prev.filter((e) => !e.simulated));
    appendSessionEvent(
      "Demo session changes cleared. Showing live database state.",
      "demo",
      true,
    );
  }, [appendSessionEvent, persistDemoOverrides]);

  const updateChargerStatus = useCallback(
    async (chargerId: number, status: ChargerStatus): Promise<MutationResult> => {
      const targetCharger = chargers.find((c) => c.id === chargerId);
      if (!targetCharger) {
        return {
          ok: false,
          simulated: isDemoMode,
          message: "Charger record could not be located.",
        };
      }

      if (isDemoMode) {
        persistDemoOverrides({
          ...demoOverrides,
          chargerStatuses: {
            ...demoOverrides.chargerStatuses,
            [chargerId]: status,
          },
        });
        appendSessionEvent(
          `${formatChargerCode(chargerId)} (${targetCharger.stationName}) set to ${status}`,
          "status",
          true,
        );
        return {
          ok: true,
          simulated: true,
          message: `${formatChargerCode(chargerId)} updated to ${status} in your demo session (shared database unchanged).`,
        };
      }

      try {
        await apiRequest<Charger>(`/chargers/${chargerId}/status`, {
          method: "PUT",
          token: authSession.token,
          body: { status },
        });
        await fetchNetworkSnapshot();
        appendSessionEvent(
          `${formatChargerCode(chargerId)} (${targetCharger.stationName}) set to ${status}`,
          "status",
          false,
        );
        return {
          ok: true,
          simulated: false,
          message: `${formatChargerCode(chargerId)} status confirmed as ${status}.`,
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          signOut();
        }
        return {
          ok: false,
          simulated: false,
          message:
            err instanceof Error
              ? err.message
              : "Failed to update charger status.",
        };
      }
    },
    [
      appendSessionEvent,
      authSession,
      chargers,
      demoOverrides,
      fetchNetworkSnapshot,
      isDemoMode,
      persistDemoOverrides,
      signOut,
    ],
  );

  const createMaintenanceTicket = useCallback(
    async (
      chargerId: number,
      issue: string,
      priority: TicketPriority,
    ): Promise<MutationResult> => {
      const targetCharger = chargers.find((c) => c.id === chargerId);
      if (!targetCharger) {
        return {
          ok: false,
          simulated: isDemoMode,
          message: "Select a valid charger before submitting a ticket.",
        };
      }

      const trimmedIssue = issue.trim();
      if (trimmedIssue.length < 3) {
        return {
          ok: false,
          simulated: isDemoMode,
          message: "Enter at least 3 characters describing the fault.",
        };
      }

      if (isDemoMode) {
        const nextId = demoOverrides.nextDemoTicketId;
        const newTicket: MaintenanceTicket = {
          id: nextId,
          issue: trimmedIssue,
          priority,
          status: "Open",
          createdAt: new Date().toISOString(),
          isDemoSimulated: true,
          charger: { ...targetCharger, status: "Maintenance" },
        };

        persistDemoOverrides({
          ...demoOverrides,
          chargerStatuses: {
            ...demoOverrides.chargerStatuses,
            [chargerId]: "Maintenance",
          },
          createdTickets: [newTicket, ...demoOverrides.createdTickets],
          nextDemoTicketId: nextId - 1,
        });

        appendSessionEvent(
          `Ticket ${formatTicketCode(nextId)} opened for ${formatChargerCode(chargerId)} (${priority})`,
          "ticket",
          true,
        );

        return {
          ok: true,
          simulated: true,
          message: `Ticket ${formatTicketCode(nextId)} simulated for ${formatChargerCode(chargerId)} (shared database unchanged).`,
        };
      }

      try {
        const created = await apiRequest<MaintenanceTicket>("/maintenance", {
          method: "POST",
          token: authSession.token,
          body: {
            chargerId,
            issue: trimmedIssue,
            priority,
          },
        });
        await fetchNetworkSnapshot();
        appendSessionEvent(
          `Ticket ${formatTicketCode(created.id)} opened for ${formatChargerCode(chargerId)} (${priority})`,
          "ticket",
          false,
        );
        return {
          ok: true,
          simulated: false,
          message: `Ticket ${formatTicketCode(created.id)} created and ${formatChargerCode(chargerId)} placed in Maintenance.`,
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          signOut();
        }
        return {
          ok: false,
          simulated: false,
          message:
            err instanceof Error
              ? err.message
              : "Failed to create maintenance ticket.",
        };
      }
    },
    [
      appendSessionEvent,
      authSession,
      chargers,
      demoOverrides,
      fetchNetworkSnapshot,
      isDemoMode,
      persistDemoOverrides,
      signOut,
    ],
  );

  const resolveMaintenanceTicket = useCallback(
    async (ticketId: number): Promise<MutationResult> => {
      const targetTicket = tickets.find((t) => t.id === ticketId);
      if (!targetTicket) {
        return {
          ok: false,
          simulated: isDemoMode,
          message: "Maintenance ticket not found.",
        };
      }

      if (isDemoMode) {
        if (demoOverrides.resolvedTicketIds.includes(ticketId)) {
          return {
            ok: false,
            simulated: true,
            message: "Ticket is already resolved in this demo session.",
          };
        }

        persistDemoOverrides({
          ...demoOverrides,
          resolvedTicketIds: [...demoOverrides.resolvedTicketIds, ticketId],
        });

        appendSessionEvent(
          `Ticket ${formatTicketCode(ticketId)} resolved`,
          "resolve",
          true,
        );

        return {
          ok: true,
          simulated: true,
          message: `Ticket ${formatTicketCode(ticketId)} resolved in demo session. Update charger status separately if hardware is ready.`,
        };
      }

      try {
        await apiRequest<MaintenanceTicket>(`/maintenance/${ticketId}/resolve`, {
          method: "PUT",
          token: authSession.token,
        });
        await fetchNetworkSnapshot();
        appendSessionEvent(
          `Ticket ${formatTicketCode(ticketId)} resolved`,
          "resolve",
          false,
        );
        return {
          ok: true,
          simulated: false,
          message: `Ticket ${formatTicketCode(ticketId)} resolved. Confirm charger status separately if unit is back online.`,
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          signOut();
        }
        return {
          ok: false,
          simulated: false,
          message:
            err instanceof Error
              ? err.message
              : "Failed to resolve maintenance ticket.",
        };
      }
    },
    [
      appendSessionEvent,
      authSession,
      demoOverrides,
      fetchNetworkSnapshot,
      isDemoMode,
      persistDemoOverrides,
      signOut,
      tickets,
    ],
  );

  const resetNetworkFilters = useCallback(() => {
    setNetworkFilters(DEFAULT_NETWORK_FILTERS);
  }, []);

  const triggerFitBounds = useCallback(() => {
    setFitBoundsTrigger((n) => n + 1);
  }, []);

  const value: GridwatchContextValue = {
    chargers,
    tickets,
    stations,
    stats,
    analytics,
    pollingState,
    pollingError,
    lastSuccessfulAt,
    isInitialLoading: !hasLoadedOnce && pollingState === "connecting",
    refreshNow: fetchNetworkSnapshot,
    authSession,
    isDemoMode,
    hasDemoChanges,
    signIn,
    signOut,
    resetDemoSandbox,
    updateChargerStatus,
    createMaintenanceTicket,
    resolveMaintenanceTicket,
    networkFilters,
    setNetworkFilters,
    resetNetworkFilters,
    selectedChargerId,
    setSelectedChargerId,
    fitBoundsTrigger,
    triggerFitBounds,
    sessionEvents,
  };

  return (
    <GridwatchContext.Provider value={value}>
      {children}
    </GridwatchContext.Provider>
  );
}

export function useGridwatch() {
  const ctx = useContext(GridwatchContext);
  if (!ctx) {
    throw new Error("useGridwatch must be used within GridwatchProvider");
  }
  return ctx;
}
