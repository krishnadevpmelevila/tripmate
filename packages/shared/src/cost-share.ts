/**
 * Cost sharing, not fares: contributions are capped so a driver can only recover running costs.
 *
 * - The city sets a maximum running cost per km for each vehicle type (legal review).
 * - That cost is split between everyone in the vehicle, driver included (seats offered + 1).
 * - A passenger pays for the part of the route they travel.
 */

export interface CostShareInput {
  maxPerKm: number;
  routeMeters: number;
  seatsOffered: number;
  roundTo: number;
}

/** Highest contribution a driver may ask per seat for the whole route. */
export function maxContributionPerSeat({ maxPerKm, routeMeters, seatsOffered, roundTo }: CostShareInput): number {
  const perPerson = (maxPerKm * routeMeters) / 1000 / (seatsOffered + 1);
  return Math.max(0, Math.floor(perPerson / roundTo) * roundTo);
}

export interface ContributionBreakdown {
  /** Driver's proposed amount for the full route, per seat. */
  perSeatFullRoute: number;
  routeMeters: number;
  passengerMeters: number;
  /** Proportional share before rounding. */
  proportional: number;
  roundTo: number;
  seats: number;
  /** Final amount for this booking. */
  total: number;
}

/** A passenger's contribution: proportional to their distance, rounded to the nearest step. */
export function bookingContribution(perSeatFullRoute: number, routeMeters: number, passengerMeters: number, seats: number, roundTo: number): ContributionBreakdown {
  const fraction = routeMeters > 0 ? Math.min(1, Math.max(0, passengerMeters / routeMeters)) : 1;
  const proportional = perSeatFullRoute * fraction;
  const perSeat = Math.round(proportional / roundTo) * roundTo;
  return {
    perSeatFullRoute,
    routeMeters,
    passengerMeters: Math.round(passengerMeters),
    proportional: Math.round(proportional * 100) / 100,
    roundTo,
    seats,
    total: perSeat * seats,
  };
}
