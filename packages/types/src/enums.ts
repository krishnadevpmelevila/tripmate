/**
 * Domain enums shared by the API, mobile app and admin dashboard.
 *
 * These mirror the Prisma enums in services/api/prisma/schema.prisma. The API
 * test suite asserts both stay in sync, so change them together.
 */

const values = <T extends string>(...v: T[]) =>
  Object.freeze(Object.fromEntries(v.map((k) => [k, k])) as { readonly [K in T]: K });

export const RolePreference = values('DRIVER', 'PASSENGER', 'BOTH');
export type RolePreference = keyof typeof RolePreference;

export const VehicleType = values('CAR', 'BIKE');
export type VehicleType = keyof typeof VehicleType;

export const VerificationStatus = values('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'SUSPENDED');
export type VerificationStatus = keyof typeof VerificationStatus;

export const DocumentType = values(
  'IDENTITY_AADHAAR',
  'IDENTITY_PAN',
  'IDENTITY_PASSPORT',
  'IDENTITY_VOTER_ID',
  'DRIVING_LICENCE',
  'REGISTRATION_CERTIFICATE',
  'INSURANCE',
  'PUC',
  'OTHER',
);
export type DocumentType = keyof typeof DocumentType;

export const BookingStatus = values(
  'DRAFT',
  'REQUESTED',
  'ACCEPTED',
  'CONFIRMED',
  'DRIVER_ARRIVED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'DISPUTED',
);
export type BookingStatus = keyof typeof BookingStatus;

export const BookingCancellationReason = values(
  'PASSENGER_WITHDREW',
  'PASSENGER_PLANS_CHANGED',
  'DRIVER_REJECTED',
  'DRIVER_CANCELLED_TRIP',
  'PASSENGER_NO_SHOW',
  'DRIVER_NO_SHOW',
  'SAFETY_CONCERN',
  'REPLACED_BY_BACKUP',
  'ADMIN_ACTION',
  'OTHER',
);
export type BookingCancellationReason = keyof typeof BookingCancellationReason;

export const TripStatus = values('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
export type TripStatus = keyof typeof TripStatus;

export const RideOfferStatus = values('ACTIVE', 'PAUSED', 'ENDED');
export type RideOfferStatus = keyof typeof RideOfferStatus;

export const BookingMode = values('DISABLED', 'PILOT', 'PUBLIC');
export type BookingMode = keyof typeof BookingMode;

export const JourneyDirection = values('OUTBOUND', 'RETURN');
export type JourneyDirection = keyof typeof JourneyDirection;

export const CommuteRole = values('DRIVER', 'PASSENGER', 'EITHER');
export type CommuteRole = keyof typeof CommuteRole;

export const DayOfWeek = values('MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN');
export type DayOfWeek = keyof typeof DayOfWeek;

export const GroupMemberRole = values('OWNER', 'ADMIN', 'MEMBER');
export type GroupMemberRole = keyof typeof GroupMemberRole;

export const GroupMembershipStatus = values(
  'INVITED',
  'REQUESTED',
  'ACTIVE',
  'LEFT',
  'REMOVED',
  'DECLINED',
);
export type GroupMembershipStatus = keyof typeof GroupMembershipStatus;

export const SavedLocationLabel = values('HOME', 'OFFICE', 'COLLEGE', 'OTHER');
export type SavedLocationLabel = keyof typeof SavedLocationLabel;

export const Gender = values('FEMALE', 'MALE', 'NON_BINARY', 'UNDISCLOSED');
export type Gender = keyof typeof Gender;

export const AdminRole = values(
  'SUPER_ADMIN',
  'OPERATIONS',
  'VERIFICATION_AGENT',
  'SAFETY_AGENT',
  'SUPPORT_AGENT',
  'ANALYST',
  'CITY_MANAGER',
);
export type AdminRole = keyof typeof AdminRole;

export const NotificationChannel = values('PUSH', 'EMAIL', 'SMS', 'IN_APP');
export type NotificationChannel = keyof typeof NotificationChannel;

export const SafetyReportType = values('USER_REPORT', 'INCIDENT', 'SOS', 'DISPUTE');
export type SafetyReportType = keyof typeof SafetyReportType;

export const DevicePlatform = values('IOS', 'ANDROID', 'WEB');
export type DevicePlatform = keyof typeof DevicePlatform;

export const FuelType = values('PETROL', 'DIESEL', 'CNG', 'ELECTRIC', 'HYBRID');
export type FuelType = keyof typeof FuelType;

export const UserStatus = values('ACTIVE', 'SUSPENDED', 'BANNED', 'DELETION_PENDING', 'DELETED');
export type UserStatus = keyof typeof UserStatus;
