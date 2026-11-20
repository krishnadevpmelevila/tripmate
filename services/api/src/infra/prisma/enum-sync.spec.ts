import * as shared from '@tripmate/types';
import * as db from '../../generated/prisma/enums.js';

/** Shared enums (used by mobile/admin) must match the database enums exactly. */
const PAIRS = [
  'RolePreference',
  'VehicleType',
  'VerificationStatus',
  'DocumentType',
  'BookingStatus',
  'BookingCancellationReason',
  'TripStatus',
  'RideOfferStatus',
  'BookingMode',
  'JourneyDirection',
  'CommuteRole',
  'DayOfWeek',
  'GroupMemberRole',
  'GroupMembershipStatus',
  'SavedLocationLabel',
  'Gender',
  'AdminRole',
  'NotificationChannel',
  'SafetyReportType',
] as const;

describe('enum sync: @tripmate/types ↔ Prisma', () => {
  it.each(PAIRS)('%s', (name) => {
    const a = Object.values((shared as Record<string, object>)[name] ?? {})
      .map(String)
      .sort((x, y) => x.localeCompare(y));
    const b = Object.values((db as Record<string, object>)[name] ?? {})
      .map(String)
      .sort((x, y) => x.localeCompare(y));
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
  });
});
