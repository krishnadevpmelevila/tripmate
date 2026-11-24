import type { Prisma } from '../../generated/prisma/client.js';

/** How late a driver can still start a scheduled trip before it stops counting as upcoming. */
export const LATE_START_GRACE_MS = 60 * 60_000;

/**
 * "Upcoming" means under way, or scheduled and not yet more than the grace period late. A trip
 * the driver never started drops into "past" instead of lingering at the top of Home.
 */
export function upcomingTripWhere(now = Date.now()): Prisma.TripWhereInput {
  return { OR: [{ status: 'IN_PROGRESS' }, { status: 'SCHEDULED', departureAt: { gte: new Date(now - LATE_START_GRACE_MS) } }] };
}

export function pastTripWhere(now = Date.now()): Prisma.TripWhereInput {
  return { OR: [{ status: { in: ['COMPLETED', 'CANCELLED'] } }, { status: 'SCHEDULED', departureAt: { lt: new Date(now - LATE_START_GRACE_MS) } }] };
}
