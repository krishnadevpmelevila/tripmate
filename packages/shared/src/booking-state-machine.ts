import type { BookingStatus } from '@tripmate/types';

/** Who is allowed to trigger a booking transition. */
export type BookingActor = 'PASSENGER' | 'DRIVER' | 'SYSTEM' | 'ADMIN';

type TransitionTable = {
  readonly [From in BookingStatus]: { readonly [To in BookingStatus]?: readonly BookingActor[] };
};

/**
 * The booking lifecycle. Anything not listed is an illegal transition.
 *
 *  DRAFT ─► REQUESTED ─► ACCEPTED ─► CONFIRMED ─► DRIVER_ARRIVED ─► IN_PROGRESS ─► COMPLETED
 *              │             │            │              │                │             │
 *              ▼             ▼            ▼              ▼                ▼             ▼
 *       CANCELLED/EXPIRED  CANCELLED/EXPIRED  CANCELLED  CANCELLED     DISPUTED ◄──────┘
 *
 * A driver "rejecting" a request is REQUESTED → CANCELLED with reason DRIVER_REJECTED.
 */
export const BOOKING_TRANSITIONS: TransitionTable = {
  DRAFT: {
    REQUESTED: ['PASSENGER'],
    CANCELLED: ['PASSENGER', 'SYSTEM'],
  },
  REQUESTED: {
    ACCEPTED: ['DRIVER', 'SYSTEM'],
    CANCELLED: ['PASSENGER', 'DRIVER', 'SYSTEM', 'ADMIN'],
    EXPIRED: ['SYSTEM'],
  },
  ACCEPTED: {
    CONFIRMED: ['PASSENGER', 'SYSTEM'],
    CANCELLED: ['PASSENGER', 'DRIVER', 'SYSTEM', 'ADMIN'],
    EXPIRED: ['SYSTEM'],
  },
  CONFIRMED: {
    DRIVER_ARRIVED: ['DRIVER'],
    IN_PROGRESS: ['DRIVER'],
    CANCELLED: ['PASSENGER', 'DRIVER', 'SYSTEM', 'ADMIN'],
  },
  DRIVER_ARRIVED: {
    IN_PROGRESS: ['DRIVER'],
    CANCELLED: ['PASSENGER', 'DRIVER', 'ADMIN'],
  },
  IN_PROGRESS: {
    COMPLETED: ['DRIVER', 'SYSTEM'],
    DISPUTED: ['PASSENGER', 'DRIVER', 'ADMIN'],
  },
  COMPLETED: {
    DISPUTED: ['PASSENGER', 'DRIVER', 'ADMIN'],
  },
  DISPUTED: {
    COMPLETED: ['ADMIN'],
    CANCELLED: ['ADMIN'],
  },
  CANCELLED: {},
  EXPIRED: {},
};

/** States in which the booking occupies seats on the trip. */
export const SEAT_HOLDING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>([
  'ACCEPTED',
  'CONFIRMED',
  'DRIVER_ARRIVED',
  'IN_PROGRESS',
]);

/** States that count as a confirmed seat from the passenger's point of view. */
export const CONFIRMED_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>([
  'CONFIRMED',
  'DRIVER_ARRIVED',
  'IN_PROGRESS',
  'COMPLETED',
]);

export const TERMINAL_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>([
  'CANCELLED',
  'EXPIRED',
]);

export function holdsSeat(status: BookingStatus): boolean {
  return SEAT_HOLDING_STATUSES.has(status);
}

export function isTerminal(status: BookingStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

export function allowedTransitions(from: BookingStatus): BookingStatus[] {
  return Object.keys(BOOKING_TRANSITIONS[from]) as BookingStatus[];
}

export function canTransition(
  from: BookingStatus,
  to: BookingStatus,
  actor: BookingActor,
): boolean {
  return BOOKING_TRANSITIONS[from][to]?.includes(actor) ?? false;
}

export class IllegalBookingTransitionError extends Error {
  constructor(
    readonly from: BookingStatus,
    readonly to: BookingStatus,
    readonly actor: BookingActor,
  ) {
    super(`Booking cannot move from ${from} to ${to} (actor: ${actor})`);
    this.name = 'IllegalBookingTransitionError';
  }
}

export function assertTransition(
  from: BookingStatus,
  to: BookingStatus,
  actor: BookingActor,
): void {
  if (!canTransition(from, to, actor)) throw new IllegalBookingTransitionError(from, to, actor);
}

/**
 * What a transition does to the trip's seat counter.
 * RESERVE when a booking starts holding seats, RELEASE when a seat-holding
 * booking is cancelled or expires. Completion and disputes keep the count —
 * the seat was used.
 */
export type SeatEffect = 'RESERVE' | 'RELEASE' | 'NONE';

export function seatEffect(from: BookingStatus, to: BookingStatus): SeatEffect {
  const before = holdsSeat(from);
  const after = holdsSeat(to);
  if (!before && after) return 'RESERVE';
  if (before && isTerminal(to)) return 'RELEASE';
  return 'NONE';
}
