"use client";

import type { ChargerStatus } from "@/lib/types";
import { normalizeChargerStatus } from "@/lib/normalization";

/**
 * Original geometric transit-grade brand mark for Gridwatch:
 * a connected infrastructure node frame housing a stylized dual-pin EV connector bridge.
 */
export function GridwatchLogo({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="36" height="36" rx="7" fill="#152C35" />
      <rect
        x="2.5"
        y="2.5"
        width="31"
        height="31"
        rx="5"
        stroke="#2E4E5B"
        strokeWidth="1.25"
      />
      {/* Outer transit connector loop */}
      <path
        d="M9 12.5C9 10.567 10.567 9 12.5 9H23.5C25.433 9 27 10.567 27 12.5V19.5C27 23.642 23.642 27 19.5 27H16.5C12.358 27 9 23.642 9 19.5V12.5Z"
        stroke="#FFFFFF"
        strokeWidth="2.2"
      />
      {/* Dual charging terminal pins */}
      <rect x="13.25" y="13" width="2.75" height="5.25" rx="1.2" fill="#FFD43B" />
      <rect x="20" y="13" width="2.75" height="5.25" rx="1.2" fill="#FFD43B" />
      {/* Ground / network relay bar */}
      <path
        d="M14 21.5H22"
        stroke="#007F73"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Corner grid anchor nodes */}
      <circle cx="9" cy="9" r="1.5" fill="#FFD43B" />
      <circle cx="27" cy="27" r="1.5" fill="#007F73" />
    </svg>
  );
}

/**
 * Accessible status icon: encodes status via both distinct geometric shape and colour.
 * - Online: circle with energized check/pin (#007F73)
 * - Offline: octagon/diamond stop frame with cross bar (#C74242)
 * - Maintenance: rounded warning triangle/shield with bar (#AE7800)
 */
export function StatusSymbol({
  status,
  size = 14,
  className = "",
}: {
  status: string;
  size?: number;
  className?: string;
}) {
  const normalized = normalizeChargerStatus(status);

  if (normalized === "Online") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle cx="8" cy="8" r="7" fill="#007F73" />
        <path
          d="M4.8 8.2L7 10.4L11.4 5.8"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (normalized === "Offline") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <polygon
          points="5.2,1.2 10.8,1.2 14.8,5.2 14.8,10.8 10.8,14.8 5.2,14.8 1.2,10.8 1.2,5.2"
          fill="#C74242"
        />
        <path
          d="M5.5 5.5L10.5 10.5M10.5 5.5L5.5 10.5"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M7.15 2.1C7.53 1.43 8.47 1.43 8.85 2.1L14.65 12.4C15.02 13.06 14.54 13.88 13.79 13.88H2.21C1.46 13.88 0.98 13.06 1.35 12.4L7.15 2.1Z"
        fill="#AE7800"
      />
      <path
        d="M8 5.8V9.2"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11.5" r="0.95" fill="#FFFFFF" />
    </svg>
  );
}

export const STATUS_STYLES: Record<
  ChargerStatus,
  {
    badge: string;
    border: string;
    text: string;
    bg: string;
    label: string;
  }
> = {
  Online: {
    badge: "bg-[#E5F4F2] text-[#005F56] border-[#A7DCD6]",
    border: "#007F73",
    text: "#007F73",
    bg: "#E5F4F2",
    label: "Online",
  },
  Offline: {
    badge: "bg-[#FBEBEB] text-[#9E2B2B] border-[#F0BABA]",
    border: "#C74242",
    text: "#C74242",
    bg: "#FBEBEB",
    label: "Offline",
  },
  Maintenance: {
    badge: "bg-[#FDF5DF] text-[#7D5500] border-[#EBD18D]",
    border: "#AE7800",
    text: "#AE7800",
    bg: "#FDF5DF",
    label: "Maintenance",
  },
};

export function StatusBadge({
  status,
  compact = false,
}: {
  status: string;
  compact?: boolean;
}) {
  const normalized = normalizeChargerStatus(status);
  const style = STATUS_STYLES[normalized];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-semibold ${style.badge} ${
        compact ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs"
      }`}
    >
      <StatusSymbol status={normalized} size={compact ? 12 : 14} />
      <span>{style.label}</span>
    </span>
  );
}

/**
 * Pure HTML/SVG generator for Leaflet divIcons so map markers mirror the exact
 * geometric symbol + colour encoding without relying on colour alone.
 */
export function buildChargerMarkerHtml(
  status: string,
  selected: boolean,
  hasOpenTicket: boolean,
): string {
  const normalized = normalizeChargerStatus(status);
  const ring = selected
    ? `<circle cx="16" cy="16" r="14.5" fill="none" stroke="#152C35" stroke-width="2.5"/><circle cx="16" cy="16" r="12.5" fill="none" stroke="#FFD43B" stroke-width="2"/>`
    : "";
  const ticketPip = hasOpenTicket
    ? `<circle cx="26" cy="6" r="4.5" fill="#FFD43B" stroke="#152C35" stroke-width="1.5"/>`
    : "";

  if (normalized === "Online") {
    return `<svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">${ring}<circle cx="16" cy="16" r="10" fill="#007F73" stroke="#FFFFFF" stroke-width="2"/><path d="M12.2 16.2L14.8 18.8L20 13.4" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>${ticketPip}</svg>`;
  }

  if (normalized === "Offline") {
    return `<svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">${ring}<polygon points="11.5,5.5 20.5,5.5 26.5,11.5 26.5,20.5 20.5,26.5 11.5,26.5 5.5,20.5 5.5,11.5" fill="#C74242" stroke="#FFFFFF" stroke-width="2"/><path d="M12.5 12.5L19.5 19.5M19.5 12.5L12.5 19.5" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>${ticketPip}</svg>`;
  }

  return `<svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">${ring}<path d="M14.7 6.3C15.25 5.3 16.75 5.3 17.3 6.3L25.5 21.3C26.02 22.25 25.33 23.4 24.25 23.4H7.75C6.67 23.4 5.98 22.25 6.5 21.3L14.7 6.3Z" fill="#AE7800" stroke="#FFFFFF" stroke-width="2"/><path d="M16 11.5V16.2" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="19.3" r="1.2" fill="#FFFFFF"/>${ticketPip}</svg>`;
}
