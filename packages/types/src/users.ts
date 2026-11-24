import type {
  Gender,
  RolePreference,
  SavedLocationLabel,
  VerificationStatus,
} from './enums.js';

export interface MeProfile {
  firstName: string;
  lastName: string | null;
  gender: Gender;
  sameGenderRidesOnly: boolean;
  bio: string | null;
  photoUrl: string | null;
}

export interface Me {
  id: string;
  phone: string;
  email: string | null;
  emailVerified: boolean;
  rolePreference: RolePreference;
  preferredLanguage: string;
  homeCity: { slug: string; name: string } | null;
  /** Null until the user completes profile setup. */
  profile: MeProfile | null;
  verification: {
    identity: VerificationStatus | null;
    driver: VerificationStatus | null;
  };
  stats: {
    ratingAverage: number;
    ratingCount: number;
    reliabilityScore: number;
    completedTrips: number;
  };
  deletionScheduledFor: string | null;
  createdAt: string;
}

export interface SavedLocation {
  id: string;
  label: SavedLocationLabel;
  customName: string | null;
  address: string | null;
  locality: string;
  lat: number;
  lng: number;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  notifyOnSos: boolean;
}

export interface BlockedUser {
  userId: string;
  firstName: string;
  blockedAt: string;
}
