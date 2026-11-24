import { z } from 'zod';
import { BookingCancellationReason, DayOfWeek } from '@tripmate/types';
import { latitude, longitude, timeOfDay, vehicleType } from './primitives.js';

export const labelledPoint = z.object({ label: z.string().trim().min(1).max(120), lat: latitude, lng: longitude });

export const placeAutocompleteQuery = z.object({
  q: z.string().trim().min(2).max(100),
  sessionToken: z.uuid().optional(),
  lat: z.coerce.number().gte(-90).lte(90).optional(),
  lng: z.coerce.number().gte(-180).lte(180).optional(),
});
export type PlaceAutocompleteQuery = z.infer<typeof placeAutocompleteQuery>;

export const reverseGeocodeQuery = z.object({
  lat: z.coerce.number().gte(-90).lte(90),
  lng: z.coerce.number().gte(-180).lte(180),
});
export type ReverseGeocodeQuery = z.infer<typeof reverseGeocodeQuery>;

export const placeId = z.string().regex(/^[A-Za-z0-9_:-]{4,300}$/);

export const routePreviewBody = z.object({
  origin: z.object({ lat: latitude, lng: longitude }),
  destination: z.object({ lat: latitude, lng: longitude }),
});

const ridePreferences = z
  .object({
    sameGenderOnly: z.boolean().optional(),
    noSmoking: z.boolean().optional(),
    music: z.boolean().optional(),
    ac: z.boolean().optional(),
  })
  .default({});

const schedule = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ONE_OFF'), departureAt: z.iso.datetime({ offset: true }) }),
  z.object({
    type: z.literal('RECURRING'),
    days: z.array(z.enum(Object.values(DayOfWeek) as [DayOfWeek, ...DayOfWeek[]])).min(1).max(7),
    departureTime: timeOfDay,
    startDate: z.iso.date(),
    endDate: z.iso.date().nullable().optional(),
  }),
]);

export const createRideOfferBody = z.object({
  vehicleId: z.uuid(),
  origin: labelledPoint,
  destination: labelledPoint,
  /** Which alternative from route preview to use. */
  routeIndex: z.number().int().min(0).max(2).default(0),
  schedule,
  departureWindowMinutes: z.number().int().min(0).max(60).default(10),
  seatsOffered: z.number().int().min(1).max(7),
  pickupRadiusMeters: z.number().int().min(100).max(3000).default(800),
  maxDetourMinutes: z.number().int().min(0).max(30).default(10),
  /** Per seat for the whole route; null for no contribution. Must be within the city cap. */
  contributionPerSeat: z.number().min(0).max(5000).nullable().default(null),
  preferences: ridePreferences,
  autoAccept: z.boolean().default(false),
});
export type CreateRideOfferBody = z.infer<typeof createRideOfferBody>;

export const searchBody = z.object({
  origin: labelledPoint,
  destination: labelledPoint,
  departAt: z.iso.datetime({ offset: true }),
  flexibilityMinutes: z.number().int().min(0).max(120).default(20),
  seats: z.number().int().min(1).max(4).default(1),
  vehicleType: vehicleType.nullable().default(null),
  maxWalkMeters: z.number().int().min(100).max(2000).default(800),
});
export type SearchBody = z.infer<typeof searchBody>;

export const createBookingBody = z.object({
  matchId: z.uuid(),
  seats: z.number().int().min(1).max(4).default(1),
  message: z.string().trim().max(280).nullable().default(null),
});
export type CreateBookingBody = z.infer<typeof createBookingBody>;

const passengerCancelReasons = ['PASSENGER_WITHDREW', 'PASSENGER_PLANS_CHANGED', 'DRIVER_NO_SHOW', 'SAFETY_CONCERN', 'OTHER'] as const;
const driverCancelReasons = ['DRIVER_REJECTED', 'PASSENGER_NO_SHOW', 'SAFETY_CONCERN', 'OTHER'] as const;
export const cancelBookingBody = z.object({
  reason: z.enum([...new Set([...passengerCancelReasons, ...driverCancelReasons])] as [BookingCancellationReason, ...BookingCancellationReason[]]),
  note: z.string().trim().max(280).nullable().default(null),
});
export type CancelBookingBody = z.infer<typeof cancelBookingBody>;
export const PASSENGER_CANCEL_REASONS: readonly BookingCancellationReason[] = passengerCancelReasons;
export const DRIVER_CANCEL_REASONS: readonly BookingCancellationReason[] = driverCancelReasons;

export const cancelTripBody = z.object({
  reason: z.enum(['DRIVER_UNAVAILABLE', 'VEHICLE_ISSUE', 'PLANS_CHANGED', 'WEATHER_OR_ROAD', 'SAFETY_CONCERN', 'OTHER']),
  note: z.string().trim().max(280).nullable().default(null),
});
export type CancelTripBody = z.infer<typeof cancelTripBody>;

export const locationSampleBody = z.object({
  lat: latitude,
  lng: longitude,
  accuracyMeters: z.number().min(0).max(5000).nullable().default(null),
  headingDegrees: z.number().min(0).max(360).nullable().default(null),
  speedMps: z.number().min(0).max(80).nullable().default(null),
  recordedAt: z.iso.datetime({ offset: true }),
});
export type LocationSampleBody = z.infer<typeof locationSampleBody>;

export const QUICK_REPLIES = ["I'm at the pickup", 'Running 5 minutes late', 'On my way', 'Can you share your exact spot?', 'Thanks!'] as const;

export const sendMessageBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('TEXT'), body: z.string().trim().min(1).max(1000) }),
  z.object({ kind: z.literal('QUICK_REPLY'), body: z.enum(QUICK_REPLIES) }),
]);
export type SendMessageBody = z.infer<typeof sendMessageBody>;

export const RATING_TAGS = ['On time', 'Safe driving', 'Friendly', 'Clean vehicle', 'Good conversation', 'Respectful', 'Late', 'Unsafe driving', 'Rude', 'No-show'] as const;

export const ratingBody = z.object({
  stars: z.number().int().min(1).max(5),
  tags: z.array(z.enum(RATING_TAGS)).max(5).default([]),
  comment: z.string().trim().max(500).nullable().default(null),
});
export type RatingBody = z.infer<typeof ratingBody>;
