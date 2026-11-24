import type { DocumentType, FuelType, VehicleType, VerificationStatus } from './enums.js';

export interface Vehicle {
  id: string;
  type: VehicleType;
  make: string;
  model: string;
  colour: string;
  registrationNumber: string;
  year: number | null;
  fuelType: FuelType | null;
  seatCapacity: number;
  verificationStatus: VerificationStatus;
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  type: DocumentType;
  vehicleId: string | null;
  status: VerificationStatus;
  /** Upload validated by type/size/checksum; malware scanning is reported separately. */
  scanStatus: 'PENDING' | 'CLEAN' | 'REJECTED' | 'FAILED';
  expiresAt: string | null;
  numberLast4: string | null;
  rejectionReason: string | null;
  uploadedAt: string;
}

export interface RequirementStatus {
  documentType: DocumentType;
  /** For identity, any accepted government ID type satisfies the requirement. */
  acceptedTypes: DocumentType[];
  description: string | null;
  requiresExpiry: boolean;
  isRequired: boolean;
  status: VerificationStatus | 'MISSING';
  document: DocumentSummary | null;
}

export interface VerificationOverview {
  city: { slug: string; name: string } | null;
  driverStatus: VerificationStatus;
  identity: RequirementStatus;
  vehicles: { vehicle: Vehicle; status: VerificationStatus; requirements: RequirementStatus[] }[];
  /** True when the user may publish rides (driver approved and at least one approved vehicle). */
  canOfferRides: boolean;
  /** What the user should do next to be able to offer rides. */
  nextStep: VerificationNextStep;
}

export type VerificationNextStep =
  | 'CHOOSE_CITY'
  | 'ADD_VEHICLE'
  | 'UPLOAD_DOCUMENTS'
  | 'FIX_REJECTED'
  | 'RENEW_EXPIRED'
  | 'IN_REVIEW'
  | 'SUSPENDED'
  | 'DONE';

export interface UploadIntent {
  uploadId: string;
  uploadUrl: string;
  /** Headers the client must send with the PUT, exactly as given. */
  headers: Record<string, string>;
  expiresAt: string;
}
