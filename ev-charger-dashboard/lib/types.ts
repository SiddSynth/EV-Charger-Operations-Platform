export type ChargerStatus = "Online" | "Offline" | "Maintenance";
export type TicketPriority = "Low" | "Medium" | "High";
export type TicketStatus = "Open" | "Resolved";
export type UserRole = "Admin" | "Employee";

export interface Charger {
  id: number;
  stationName: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  operator: string;
  usageType: string;
  connectorType: string;
  powerKw: number;
  status: ChargerStatus | string;
}

export interface ChargerStats {
  total: number;
  online: number;
  offline: number;
  maintenance: number;
}

export interface MaintenanceTicket {
  id: number;
  issue: string;
  priority: TicketPriority | string;
  status: TicketStatus | string;
  createdAt: string;
  isDemoSimulated?: boolean;
  charger: Charger;
}

export interface PlatformUser {
  id: number;
  name: string;
  email: string;
  role: UserRole | string;
  status: "Active" | "Inactive" | string;
}

export interface AuthSession {
  token: string;
  user: PlatformUser;
}

export interface StationSummary {
  key: string;
  stationName: string;
  city: string;
  state: string;
  operator: string;
  latitude: number | null;
  longitude: number | null;
  totalChargers: number;
  onlineCount: number;
  offlineCount: number;
  maintenanceCount: number;
  onlinePercentage: number;
  totalPowerKw: number;
  chargers: Charger[];
}

export type PollingState =
  | "connecting"
  | "live"
  | "refreshing"
  | "stale"
  | "error";

export interface NetworkFilters {
  search: string;
  state: string;
  city: string;
  status: "All" | ChargerStatus;
  connector: string;
  operator: string;
}

export interface SessionEvent {
  id: string;
  timestamp: string;
  message: string;
  kind: "status" | "ticket" | "resolve" | "demo";
  simulated: boolean;
}

export interface AnalyticsSummary {
  totalChargers: number;
  totalPower: number;
  fastChargers: number;
  slowChargers: number;
  byState: Record<string, number>;
  byOperator: Record<string, number>;
  byConnector: Record<string, number>;
  byStatus: Record<ChargerStatus, number>;
  powerByState: Record<string, number>;
  powerDistribution: {
    under22Kw: number;
    from22To49Kw: number;
    from50To149Kw: number;
    kw150Plus: number;
  };
  totalOpenTickets: number;
  highPriorityOpenTickets: number;
  openTicketsByState: Record<string, number>;
  openTicketsByCity: Record<string, number>;
}
