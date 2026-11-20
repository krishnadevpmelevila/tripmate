import type { ColorScheme } from './tokens.js';

/** Visual tone used by status pills/badges across all surfaces. */
export type StatusTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

export function toneColors(scheme: ColorScheme, tone: StatusTone): { fg: string; bg: string } {
  switch (tone) {
    case 'brand':
      return { fg: scheme.accentText, bg: scheme.accentSubtle };
    case 'success':
      return { fg: scheme.success, bg: scheme.successSubtle };
    case 'warning':
      return { fg: scheme.warningText, bg: scheme.warningSubtle };
    case 'danger':
      return { fg: scheme.dangerText, bg: scheme.dangerSubtle };
    default:
      return { fg: scheme.textSecondary, bg: scheme.surfaceMuted };
  }
}

/** Booking status → tone + human label. Shared so mobile and admin agree. */
export const bookingStatusPresentation = {
  DRAFT: { tone: 'neutral', label: 'Draft' },
  REQUESTED: { tone: 'warning', label: 'Requested' },
  ACCEPTED: { tone: 'brand', label: 'Accepted' },
  CONFIRMED: { tone: 'success', label: 'Confirmed' },
  DRIVER_ARRIVED: { tone: 'success', label: 'Driver arrived' },
  IN_PROGRESS: { tone: 'brand', label: 'On the way' },
  COMPLETED: { tone: 'neutral', label: 'Completed' },
  CANCELLED: { tone: 'danger', label: 'Cancelled' },
  EXPIRED: { tone: 'neutral', label: 'Expired' },
  DISPUTED: { tone: 'danger', label: 'Under review' },
} as const satisfies Record<string, { tone: StatusTone; label: string }>;

export const verificationStatusPresentation = {
  PENDING: { tone: 'warning', label: 'In review' },
  APPROVED: { tone: 'success', label: 'Verified' },
  REJECTED: { tone: 'danger', label: 'Rejected' },
  EXPIRED: { tone: 'warning', label: 'Expired' },
  SUSPENDED: { tone: 'danger', label: 'Suspended' },
} as const satisfies Record<string, { tone: StatusTone; label: string }>;
