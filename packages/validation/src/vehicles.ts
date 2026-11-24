import { z } from 'zod';
import { DocumentType, FuelType, VehicleType } from '@tripmate/types';

const enumOf = <T extends string>(o: Record<string, T>) => z.enum(Object.values(o) as [T, ...T[]]);

/** Upper-cases and removes spaces, dots and hyphens: "kl-07 ab 4821" → "KL07AB4821". */
export function normaliseRegistration(input: string): string {
  return input.toUpperCase().replace(/[\s.-]/g, '');
}

/** Indian registration: state series (KL07AB4821, DL1CAB1234) or Bharat series (22BH1234AA). */
const REGISTRATION = /^(?:[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/;

export const registrationNumber = z
  .string()
  .transform(normaliseRegistration)
  .refine((v) => REGISTRATION.test(v), 'Enter a valid registration number, e.g. KL 07 AB 4821');

const currentYear = new Date().getFullYear();

export const createVehicleBody = z
  .object({
    type: enumOf(VehicleType),
    make: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(60),
    colour: z.string().trim().min(1).max(30),
    registrationNumber,
    year: z
      .number()
      .int()
      .min(1990)
      .max(currentYear + 1)
      .nullable()
      .optional(),
    fuelType: enumOf(FuelType).nullable().optional(),
    seatCapacity: z.number().int().min(1).max(7),
  })
  .refine((v) => v.type !== 'BIKE' || v.seatCapacity === 1, {
    path: ['seatCapacity'],
    message: 'A bike can carry one passenger',
  });
export type CreateVehicleBody = z.infer<typeof createVehicleBody>;

/** Registration number and type are fixed once a vehicle is added (they are what gets verified). */
export const updateVehicleBody = z
  .object({
    make: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(60),
    colour: z.string().trim().min(1).max(30),
    year: z
      .number()
      .int()
      .min(1990)
      .max(currentYear + 1)
      .nullable(),
    fuelType: enumOf(FuelType).nullable(),
    seatCapacity: z.number().int().min(1).max(7),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const ALLOWED_DOCUMENT_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const documentUploadIntentBody = z.object({
  type: enumOf(DocumentType),
  vehicleId: z.uuid().nullable().optional(),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME),
  sizeBytes: z.number().int().min(1).max(MAX_DOCUMENT_BYTES),
  /** Hex-encoded SHA-256 of the file; the upload URL only accepts these exact bytes. */
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type DocumentUploadIntentBody = z.infer<typeof documentUploadIntentBody>;

export const documentCompleteBody = z.object({
  uploadId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
  expiresAt: z.iso.date().nullable().optional(),
  numberLast4: z
    .string()
    .regex(/^[A-Za-z0-9]{4}$/)
    .nullable()
    .optional(),
});
export type DocumentCompleteBody = z.infer<typeof documentCompleteBody>;
