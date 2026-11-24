import { z } from 'zod';
import { Gender, RolePreference, SavedLocationLabel } from '@tripmate/types';
import { latitude, longitude, phoneE164 } from './primitives.js';
import { citySlug } from './cities.js';

const enumOf = <T extends string>(o: Record<string, T>) => z.enum(Object.values(o) as [T, ...T[]]);

const name = z
  .string()
  .trim()
  .min(1, 'Required')
  .max(80)
  .regex(/^[\p{L}\p{M} .'-]+$/u, 'Use letters only');

export const updateMeBody = z
  .object({
    firstName: name,
    lastName: name.nullable(),
    gender: enumOf(Gender),
    sameGenderRidesOnly: z.boolean(),
    bio: z.string().trim().max(280).nullable(),
    rolePreference: enumOf(RolePreference),
    preferredLanguage: z.enum(['en', 'ml']),
    homeCitySlug: citySlug,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type UpdateMeBody = z.infer<typeof updateMeBody>;

export const savedLocationBody = z.object({
  label: enumOf(SavedLocationLabel),
  customName: z.string().trim().min(1).max(60).nullable().optional(),
  address: z.string().trim().min(3).max(300).nullable().optional(),
  locality: z.string().trim().min(2).max(80),
  lat: latitude,
  lng: longitude,
});
export type SavedLocationBody = z.infer<typeof savedLocationBody>;
export const updateSavedLocationBody = savedLocationBody.partial().refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const emergencyContactBody = z.object({
  name: name,
  phone: phoneE164,
  relationship: z.string().trim().max(40).nullable().optional(),
  notifyOnSos: z.boolean().default(true),
});
export type EmergencyContactBody = z.infer<typeof emergencyContactBody>;
export const updateEmergencyContactBody = emergencyContactBody
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
