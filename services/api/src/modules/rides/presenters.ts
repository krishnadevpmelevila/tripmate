import type { PublicMember, VehicleSummary } from '@tripmate/types';
import type { Profile, User, Vehicle } from '../../generated/prisma/client.js';

/** Masks all but the state code and last two characters: KL07AB4821 → KL•••••21. */
export function maskRegistration(reg: string): string {
  return reg.length <= 4 ? reg : `${reg.slice(0, 2)}${'•'.repeat(Math.max(0, reg.length - 4))}${reg.slice(-2)}`;
}

export function vehicleSummary(v: Vehicle, revealRegistration: boolean): VehicleSummary {
  return {
    type: v.type,
    make: v.make,
    model: v.model,
    colour: v.colour,
    registration: revealRegistration ? v.registrationNumber : maskRegistration(v.registrationNumber),
  };
}

export type MemberRow = Pick<User, 'id' | 'createdAt'> & {
  profile: Pick<Profile, 'firstName' | 'lastName' | 'ratingAverage' | 'ratingCount' | 'reliabilityScore' | 'completedTripsAsDriver' | 'completedTripsAsPassenger' | 'identityStatus'> | null;
};

export const MEMBER_SELECT = {
  id: true,
  createdAt: true,
  profile: {
    select: {
      firstName: true,
      lastName: true,
      ratingAverage: true,
      ratingCount: true,
      reliabilityScore: true,
      completedTripsAsDriver: true,
      completedTripsAsPassenger: true,
      identityStatus: true,
    },
  },
} as const;

/** Below this, an average would let a member work out how an individual co-traveller rated them. */
export const PUBLIC_RATING_MIN_COUNT = 3;

/** Public view of a member: first name + initial and trust signals only. */
export function publicMember(u: MemberRow): PublicMember {
  const p = u.profile;
  return {
    id: u.id,
    firstName: p?.firstName ?? 'TripMate member',
    lastInitial: p?.lastName ? p.lastName.slice(0, 1).toUpperCase() : null,
    photoUrl: null,
    ratingAverage: (p?.ratingCount ?? 0) >= PUBLIC_RATING_MIN_COUNT ? Number(p?.ratingAverage) : null,
    ratingCount: p?.ratingCount ?? 0,
    reliabilityScore: Number(p?.reliabilityScore ?? 100),
    completedTrips: (p?.completedTripsAsDriver ?? 0) + (p?.completedTripsAsPassenger ?? 0),
    verified: p?.identityStatus === 'APPROVED',
    memberSince: u.createdAt.toISOString(),
  };
}
