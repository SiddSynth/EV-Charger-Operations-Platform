import type {
  AnalyticsSummary,
  Charger,
  ChargerStats,
  ChargerStatus,
  MaintenanceTicket,
  StationSummary,
} from "./types";

export function normalizeStateName(rawState?: string | null): string {
  const trimmed = (rawState ?? "").trim();
  if (!trimmed) {
    return "Unknown";
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes("keral") || lower === "keraka" || lower === "lerala") {
    return "Kerala";
  }
  if (lower.includes("karnatak")) {
    return "Karnataka";
  }
  if (lower.includes("maharashtr")) {
    return "Maharashtra";
  }
  if (lower.includes("tamil")) {
    return "Tamil Nadu";
  }
  if (lower.includes("delhi")) {
    return "Delhi";
  }
  if (lower.includes("uttar pradesh")) {
    return "Uttar Pradesh";
  }
  if (lower.includes("andhra pradesh")) {
    return "Andhra Pradesh";
  }
  if (lower.includes("west bengal")) {
    return "West Bengal";
  }
  if (lower.includes("madhya pradesh")) {
    return "Madhya Pradesh";
  }

  return trimmed
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function normalizeCityName(rawCity?: string | null): string {
  const trimmed = (rawCity ?? "").trim();
  return trimmed || "Unknown City";
}

export function normalizeOperatorName(rawOperator?: string | null): string {
  const trimmed = (rawOperator ?? "").trim();
  if (
    !trimmed ||
    trimmed === "undefined" ||
    trimmed.toLowerCase() === "(unknown operator)"
  ) {
    return "Unknown Operator";
  }
  return trimmed;
}

export function normalizeConnectorType(rawConnector?: string | null): string {
  const trimmed = (rawConnector ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown") {
    return "Unknown";
  }
  return trimmed;
}

export function normalizeChargerStatus(rawStatus?: string | null): ChargerStatus {
  const trimmed = (rawStatus ?? "").trim();
  if (trimmed === "Offline" || trimmed === "Maintenance") {
    return trimmed;
  }
  return "Online";
}

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  const latNum = typeof lat === "number" ? lat : Number(lat);
  const lngNum = typeof lng === "number" ? lng : Number(lng);

  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
    return false;
  }
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
    return false;
  }
  if (latNum === 0 && lngNum === 0) {
    return false;
  }
  return true;
}

export function formatChargerCode(id: number): string {
  return `CH-${String(id).padStart(3, "0")}`;
}

export function formatTicketCode(id: number): string {
  if (id < 0) {
    return `MT-D${String(Math.abs(id)).padStart(2, "0")}`;
  }
  return `MT-${String(id).padStart(3, "0")}`;
}

/**
 * Aggregates chargers into distinct physical stations without merging unrelated
 * locations that merely share a station name.
 */
export function buildStationSummaries(chargers: Charger[]): StationSummary[] {
  const map = new Map<string, StationSummary>();

  for (const charger of chargers) {
    const stationName = (charger.stationName || "Unnamed Station").trim();
    const city = normalizeCityName(charger.city);
    const state = normalizeStateName(charger.state);
    const operator = normalizeOperatorName(charger.operator);
    const hasCoords = isValidCoordinate(charger.latitude, charger.longitude);
    const coordBucket = hasCoords
      ? `${charger.latitude.toFixed(3)},${charger.longitude.toFixed(3)}`
      : "no-coords";

    const key = [
      stationName.toLowerCase(),
      city.toLowerCase(),
      state.toLowerCase(),
      operator.toLowerCase(),
      coordBucket,
    ].join("::");

    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        stationName,
        city,
        state,
        operator,
        latitude: hasCoords ? charger.latitude : null,
        longitude: hasCoords ? charger.longitude : null,
        totalChargers: 0,
        onlineCount: 0,
        offlineCount: 0,
        maintenanceCount: 0,
        onlinePercentage: 0,
        totalPowerKw: 0,
        chargers: [],
      };
      map.set(key, entry);
    }

    const status = normalizeChargerStatus(charger.status);
    entry.totalChargers += 1;
    if (status === "Online") entry.onlineCount += 1;
    else if (status === "Offline") entry.offlineCount += 1;
    else if (status === "Maintenance") entry.maintenanceCount += 1;

    entry.totalPowerKw =
      Math.round((entry.totalPowerKw + (Number(charger.powerKw) || 0)) * 10) /
      10;
    entry.chargers.push(charger);
  }

  for (const station of map.values()) {
    station.onlinePercentage =
      station.totalChargers > 0
        ? Math.round((station.onlineCount / station.totalChargers) * 100)
        : 0;
  }

  return Array.from(map.values()).sort((a, b) =>
    a.stationName.localeCompare(b.stationName, undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );
}

export function computeStats(chargers: Charger[]): ChargerStats {
  let online = 0;
  let offline = 0;
  let maintenance = 0;

  for (const c of chargers) {
    const status = normalizeChargerStatus(c.status);
    if (status === "Online") online += 1;
    else if (status === "Offline") offline += 1;
    else maintenance += 1;
  }

  return {
    total: chargers.length,
    online,
    offline,
    maintenance,
  };
}

export function computeAnalyticsFromData(
  chargers: Charger[],
  tickets: MaintenanceTicket[],
): AnalyticsSummary {
  const byState: Record<string, number> = {};
  const byOperator: Record<string, number> = {};
  const byConnector: Record<string, number> = {};
  const byStatus: Record<ChargerStatus, number> = {
    Online: 0,
    Offline: 0,
    Maintenance: 0,
  };
  const powerByState: Record<string, number> = {};
  const powerDistribution = {
    under22Kw: 0,
    from22To49Kw: 0,
    from50To149Kw: 0,
    kw150Plus: 0,
  };

  let totalPower = 0;
  let fastChargers = 0;
  let slowChargers = 0;

  for (const charger of chargers) {
    const state = normalizeStateName(charger.state);
    byState[state] = (byState[state] || 0) + 1;

    const operator = normalizeOperatorName(charger.operator);
    byOperator[operator] = (byOperator[operator] || 0) + 1;

    const connector = normalizeConnectorType(charger.connectorType);
    byConnector[connector] = (byConnector[connector] || 0) + 1;

    const status = normalizeChargerStatus(charger.status);
    byStatus[status] += 1;

    const power = Number.isFinite(Number(charger.powerKw))
      ? Number(charger.powerKw)
      : 0;
    totalPower += power;
    powerByState[state] =
      Math.round(((powerByState[state] || 0) + power) * 10) / 10;

    if (power >= 150) powerDistribution.kw150Plus += 1;
    else if (power >= 50) powerDistribution.from50To149Kw += 1;
    else if (power >= 22) powerDistribution.from22To49Kw += 1;
    else powerDistribution.under22Kw += 1;

    if (power >= 50) fastChargers += 1;
    else slowChargers += 1;
  }

  const openTicketsByState: Record<string, number> = {};
  const openTicketsByCity: Record<string, number> = {};
  let totalOpenTickets = 0;
  let highPriorityOpenTickets = 0;

  for (const ticket of tickets) {
    if ((ticket.status || "").toLowerCase() !== "open") {
      continue;
    }
    totalOpenTickets += 1;
    if ((ticket.priority || "").toLowerCase() === "high") {
      highPriorityOpenTickets += 1;
    }
    if (ticket.charger) {
      const state = normalizeStateName(ticket.charger.state);
      const city = normalizeCityName(ticket.charger.city);
      const locationKey = `${city}, ${state}`;
      openTicketsByState[state] = (openTicketsByState[state] || 0) + 1;
      openTicketsByCity[locationKey] =
        (openTicketsByCity[locationKey] || 0) + 1;
    }
  }

  return {
    totalChargers: chargers.length,
    totalPower: Math.round(totalPower * 10) / 10,
    fastChargers,
    slowChargers,
    byState,
    byOperator,
    byConnector,
    byStatus,
    powerByState,
    powerDistribution,
    totalOpenTickets,
    highPriorityOpenTickets,
    openTicketsByState,
    openTicketsByCity,
  };
}

/**
 * Calculates elapsed time since a valid timestamp using Temporal + Intl.DurationFormat
 * when available, falling back cleanly for environments without native Temporal.
 */
export function formatElapsedDuration(
  isoDate?: string | null,
  nowMs: number = Date.now(),
): string | null {
  if (!isoDate) return null;
  const parsedMs = Date.parse(isoDate);
  if (!Number.isFinite(parsedMs) || parsedMs > nowMs + 60_000) {
    return null;
  }

  const diffSeconds = Math.max(0, Math.floor((nowMs - parsedMs) / 1000));
  if (diffSeconds < 60) {
    return "Just now";
  }

  const days = Math.floor(diffSeconds / 86400);
  const hours = Math.floor((diffSeconds % 86400) / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);

  const IntlAny = Intl as unknown as {
    DurationFormat?: new (
      locale?: string,
      options?: { style?: "long" | "short" | "narrow" | "digital" },
    ) => { format: (d: Record<string, number>) => string };
  };

  if (typeof IntlAny.DurationFormat === "function") {
    try {
      const formatter = new IntlAny.DurationFormat("en", { style: "narrow" });
      if (days > 0) {
        return `${formatter.format({ days, hours })} ago`;
      }
      if (hours > 0) {
        return `${formatter.format({ hours, minutes })} ago`;
      }
      return `${formatter.format({ minutes })} ago`;
    } catch {
      // Fallback below
    }
  }

  if (days > 0) return `${days}d ${hours}h ago`;
  if (hours > 0) return `${hours}h ${minutes}m ago`;
  return `${minutes}m ago`;
}

export function formatAbsoluteTimestamp(isoDate?: string | null): string {
  if (!isoDate) return "Unknown date";
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return "Unknown date";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms));
}
