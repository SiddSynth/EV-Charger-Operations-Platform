export const CHARGER_STATUSES = ['Online', 'Offline', 'Maintenance'] as const;
export type ChargerStatus = (typeof CHARGER_STATUSES)[number];

export const TICKET_PRIORITIES = ['Low', 'Medium', 'High'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const USER_ROLES = ['Admin', 'Employee'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export function normalizeStateName(rawState?: string | null): string {
  const trimmed = (rawState ?? '').trim();
  if (!trimmed) {
    return 'Unknown';
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('keral') ||
    lower === 'keraka' ||
    lower === 'lerala'
  ) {
    return 'Kerala';
  }
  if (lower.includes('karnatak')) {
    return 'Karnataka';
  }
  if (lower.includes('maharashtr')) {
    return 'Maharashtra';
  }
  if (lower.includes('tamil')) {
    return 'Tamil Nadu';
  }
  if (lower.includes('delhi')) {
    return 'Delhi';
  }
  if (lower.includes('uttar pradesh')) {
    return 'Uttar Pradesh';
  }
  if (lower.includes('andhra pradesh')) {
    return 'Andhra Pradesh';
  }
  if (lower.includes('west bengal')) {
    return 'West Bengal';
  }
  if (lower.includes('madhya pradesh')) {
    return 'Madhya Pradesh';
  }

  return trimmed
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function normalizeOperatorName(rawOperator?: string | null): string {
  const trimmed = (rawOperator ?? '').trim();
  if (
    !trimmed ||
    trimmed === 'undefined' ||
    trimmed.toLowerCase() === '(unknown operator)'
  ) {
    return 'Unknown Operator';
  }
  return trimmed;
}

export function normalizeConnectorType(rawConnector?: string | null): string {
  const trimmed = (rawConnector ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') {
    return 'Unknown';
  }
  return trimmed;
}
