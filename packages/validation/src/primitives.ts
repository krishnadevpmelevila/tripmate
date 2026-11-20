import { z } from 'zod';
import { DayOfWeek, VehicleType } from '@tripmate/types';

/** E.164 phone number. India (+91) numbers must be 10 digits starting 6–9. */
export const phoneE164 = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Enter the phone number in international format, e.g. +919876543210')
  .refine((v) => !v.startsWith('+91') || /^\+91[6-9]\d{9}$/.test(v), {
    message: 'Enter a valid 10-digit Indian mobile number',
  });

/** Normalises common Indian inputs ("98765 43210", "09876543210") to E.164. */
export function normaliseIndianPhone(input: string): string {
  const digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  const local = digits.replace(/^0+/, '');
  if (local.length === 10) return `+91${local}`;
  if (local.length === 12 && local.startsWith('91')) return `+${local}`;
  return digits;
}

export const latitude = z.number().gte(-90).lte(90);
export const longitude = z.number().gte(-180).lte(180);

export const latLng = z.object({ lat: latitude, lng: longitude });
export type LatLngInput = z.infer<typeof latLng>;

/** 24h wall-clock time in the city's timezone, "HH:mm". */
export const timeOfDay = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24-hour) format');

export const dayOfWeek = z.enum(Object.values(DayOfWeek) as [DayOfWeek, ...DayOfWeek[]]);
export const daysOfWeek = z
  .array(dayOfWeek)
  .min(1)
  .max(7)
  .refine((d) => new Set(d).size === d.length, {
    message: 'Days must not repeat',
  });

export const vehicleType = z.enum(Object.values(VehicleType) as [VehicleType, ...VehicleType[]]);

export const uuid = z.uuid();

export const cursorPagination = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CursorPagination = z.infer<typeof cursorPagination>;
