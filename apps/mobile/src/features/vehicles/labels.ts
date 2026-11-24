import type { DocumentType, VerificationNextStep, VerificationStatus } from '@tripmate/types';
import { verificationStatusPresentation, type StatusTone } from '@tripmate/ui';

export const documentLabels: Record<DocumentType, { title: string; hint: string }> = {
  IDENTITY_AADHAAR: { title: 'Aadhaar card', hint: 'Mask the first 8 digits if you prefer (masked Aadhaar is accepted).' },
  IDENTITY_PAN: { title: 'PAN card', hint: 'Photo of the front of the card.' },
  IDENTITY_PASSPORT: { title: 'Passport', hint: 'The page with your photo.' },
  IDENTITY_VOTER_ID: { title: 'Voter ID', hint: 'Photo of the front of the card.' },
  DRIVING_LICENCE: { title: 'Driving licence', hint: 'Must cover the vehicle class you drive (LMV for cars, MCWG for bikes).' },
  REGISTRATION_CERTIFICATE: { title: 'Registration certificate (RC)', hint: 'The RC for this vehicle, in your name.' },
  INSURANCE: { title: 'Insurance', hint: 'A valid policy for this vehicle.' },
  PUC: { title: 'Pollution certificate (PUC)', hint: 'A valid PUC for this vehicle.' },
  OTHER: { title: 'Other document', hint: '' },
};

/** What to tell a would-be driver about where they are in verification. */
export const nextStepPresentation: Record<VerificationNextStep, { label: string; tone: StatusTone; detail: string }> = {
  CHOOSE_CITY: { label: 'Choose city', tone: 'warning', detail: 'Set your city in your profile first.' },
  ADD_VEHICLE: { label: 'Not started', tone: 'neutral', detail: 'Add your vehicle to begin.' },
  UPLOAD_DOCUMENTS: { label: 'Documents needed', tone: 'warning', detail: 'Add the remaining documents.' },
  FIX_REJECTED: { label: 'Action needed', tone: 'danger', detail: 'A document was rejected. Upload a new one.' },
  RENEW_EXPIRED: { label: 'Expired', tone: 'warning', detail: 'A document has expired. Upload the renewed one.' },
  IN_REVIEW: { label: 'In review', tone: 'warning', detail: 'We’ll let you know once it’s checked.' },
  SUSPENDED: { label: 'Suspended', tone: 'danger', detail: 'Contact support about your account.' },
  DONE: { label: 'Verified', tone: 'success', detail: 'You can offer rides.' },
};

/** Badge for a vehicle: "Documents needed" beats the stored status when anything is missing. */
export function vehicleBadge(
  status: VerificationStatus,
  requirements: { status: VerificationStatus | 'MISSING' }[] | undefined,
): { label: string; tone: StatusTone } {
  if (status !== 'SUSPENDED' && requirements?.some((r) => r.status === 'MISSING')) return { label: 'Documents needed', tone: 'warning' };
  return verificationStatusPresentation[status];
}
