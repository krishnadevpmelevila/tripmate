import type { DocumentType, VehicleType, VerificationStatus } from '@tripmate/types';

/** Any of these satisfies the identity requirement. */
export const IDENTITY_TYPES: DocumentType[] = ['IDENTITY_AADHAAR', 'IDENTITY_PAN', 'IDENTITY_PASSPORT', 'IDENTITY_VOTER_ID'];

/** Documents about the person (no vehicle attached). Everything else belongs to a vehicle. */
export const PERSON_LEVEL_TYPES = new Set<DocumentType>([...IDENTITY_TYPES, 'DRIVING_LICENCE']);
export const VEHICLE_LEVEL_TYPES = new Set<DocumentType>(['REGISTRATION_CERTIFICATE', 'INSURANCE', 'PUC']);

export function isIdentity(type: DocumentType): boolean {
  return IDENTITY_TYPES.includes(type);
}

export interface DocState {
  status: VerificationStatus;
  expiresAt: Date | null;
}

/** Effective status of a requirement given its latest document. Approved-but-expired counts as EXPIRED. */
export function requirementStatus(doc: DocState | null, today: Date): VerificationStatus | 'MISSING' {
  if (!doc) return 'MISSING';
  if (doc.status === 'APPROVED' && doc.expiresAt && doc.expiresAt < startOfDay(today)) return 'EXPIRED';
  return doc.status;
}

/**
 * Combines requirement statuses. All approved → APPROVED. Otherwise the most actionable problem
 * wins: SUSPENDED > REJECTED > EXPIRED > PENDING (which includes missing documents).
 */
export function combine(statuses: (VerificationStatus | 'MISSING')[]): VerificationStatus {
  if (statuses.length > 0 && statuses.every((s) => s === 'APPROVED')) return 'APPROVED';
  for (const s of ['SUSPENDED', 'REJECTED', 'EXPIRED'] as const) if (statuses.includes(s)) return s;
  return 'PENDING';
}

/** An admin suspension is never overwritten by document recomputation. */
export function withSuspension(current: VerificationStatus | null | undefined, computed: VerificationStatus): VerificationStatus {
  return current === 'SUSPENDED' ? 'SUSPENDED' : computed;
}

export function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export interface RequirementRow {
  vehicleType: VehicleType | null;
  documentType: DocumentType;
  isRequired: boolean;
}

/** Driver-level requirements: identity, plus a driving licence if any vehicle type requires one. */
export function driverRequirementTypes(reqs: RequirementRow[], vehicleTypes: VehicleType[]): DocumentType[] {
  const types = new Set<DocumentType>();
  for (const r of reqs) {
    if (!r.isRequired) continue;
    if (r.vehicleType === null && isIdentity(r.documentType)) types.add('IDENTITY_AADHAAR');
    if (r.documentType === 'DRIVING_LICENCE' && r.vehicleType && vehicleTypes.includes(r.vehicleType)) types.add('DRIVING_LICENCE');
  }
  return [...types];
}

export function vehicleRequirementTypes(reqs: RequirementRow[], vehicleType: VehicleType): DocumentType[] {
  return reqs.filter((r) => r.isRequired && r.vehicleType === vehicleType && VEHICLE_LEVEL_TYPES.has(r.documentType)).map((r) => r.documentType);
}

export type NextStep =
  | 'CHOOSE_CITY'
  | 'ADD_VEHICLE'
  | 'UPLOAD_DOCUMENTS'
  | 'FIX_REJECTED'
  | 'RENEW_EXPIRED'
  | 'IN_REVIEW'
  | 'SUSPENDED'
  | 'DONE';

/** The single most useful thing to tell a would-be driver, in priority order. */
export function nextStep(input: {
  hasCity: boolean;
  canOfferRides: boolean;
  vehicleCount: number;
  statuses: (VerificationStatus | 'MISSING')[];
}): NextStep {
  if (!input.hasCity) return 'CHOOSE_CITY';
  if (input.canOfferRides) return 'DONE';
  if (input.statuses.includes('SUSPENDED')) return 'SUSPENDED';
  if (input.statuses.includes('REJECTED')) return 'FIX_REJECTED';
  if (input.statuses.includes('EXPIRED')) return 'RENEW_EXPIRED';
  if (input.vehicleCount === 0) return 'ADD_VEHICLE';
  if (input.statuses.includes('MISSING')) return 'UPLOAD_DOCUMENTS';
  return 'IN_REVIEW';
}
