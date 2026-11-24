import { combine, nextStep, driverRequirementTypes, requirementStatus, vehicleRequirementTypes, withSuspension } from './rules.js';

const today = new Date('2026-11-21T10:00:00Z');

describe('requirementStatus', () => {
  it('is MISSING without a document', () => expect(requirementStatus(null, today)).toBe('MISSING'));
  it('treats approved documents past expiry as EXPIRED', () => {
    expect(requirementStatus({ status: 'APPROVED', expiresAt: new Date('2026-11-20') }, today)).toBe('EXPIRED');
    expect(requirementStatus({ status: 'APPROVED', expiresAt: new Date('2026-11-21') }, today)).toBe('APPROVED');
    expect(requirementStatus({ status: 'APPROVED', expiresAt: null }, today)).toBe('APPROVED');
  });
  it('passes through other statuses', () => {
    expect(requirementStatus({ status: 'REJECTED', expiresAt: null }, today)).toBe('REJECTED');
  });
});

describe('combine', () => {
  it('approves only when everything is approved', () => {
    expect(combine(['APPROVED', 'APPROVED'])).toBe('APPROVED');
    expect(combine(['APPROVED', 'MISSING'])).toBe('PENDING');
    expect(combine([])).toBe('PENDING');
  });
  it('surfaces the most actionable problem', () => {
    expect(combine(['APPROVED', 'EXPIRED', 'REJECTED'])).toBe('REJECTED');
    expect(combine(['PENDING', 'EXPIRED'])).toBe('EXPIRED');
    expect(combine(['REJECTED', 'SUSPENDED'])).toBe('SUSPENDED');
  });
});

describe('withSuspension', () => {
  it('never lifts an admin suspension', () => {
    expect(withSuspension('SUSPENDED', 'APPROVED')).toBe('SUSPENDED');
    expect(withSuspension('PENDING', 'APPROVED')).toBe('APPROVED');
  });
});

describe('requirement selection', () => {
  const reqs = [
    { vehicleType: null, documentType: 'IDENTITY_AADHAAR', isRequired: true },
    { vehicleType: 'CAR', documentType: 'DRIVING_LICENCE', isRequired: true },
    { vehicleType: 'CAR', documentType: 'REGISTRATION_CERTIFICATE', isRequired: true },
    { vehicleType: 'CAR', documentType: 'PUC', isRequired: true },
    { vehicleType: 'BIKE', documentType: 'INSURANCE', isRequired: false },
  ] as const;

  it('needs a licence only for vehicle types the user has', () => {
    expect(driverRequirementTypes([...reqs], ['CAR']).sort()).toEqual(['DRIVING_LICENCE', 'IDENTITY_AADHAAR']);
    expect(driverRequirementTypes([...reqs], [])).toEqual(['IDENTITY_AADHAAR']);
  });

  it('selects required vehicle documents by type', () => {
    expect(vehicleRequirementTypes([...reqs], 'CAR')).toEqual(['REGISTRATION_CERTIFICATE', 'PUC']);
    expect(vehicleRequirementTypes([...reqs], 'BIKE')).toEqual([]);
  });
});

describe('nextStep', () => {
  const base = { hasCity: true, canOfferRides: false, vehicleCount: 1, statuses: ['PENDING'] as ('PENDING' | 'MISSING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'SUSPENDED')[] };
  it('guides a new driver step by step', () => {
    expect(nextStep({ ...base, hasCity: false })).toBe('CHOOSE_CITY');
    expect(nextStep({ ...base, vehicleCount: 0, statuses: ['MISSING'] })).toBe('ADD_VEHICLE');
    expect(nextStep({ ...base, statuses: ['PENDING', 'MISSING'] })).toBe('UPLOAD_DOCUMENTS');
    expect(nextStep({ ...base, statuses: ['PENDING', 'APPROVED'] })).toBe('IN_REVIEW');
    expect(nextStep({ ...base, canOfferRides: true, statuses: ['APPROVED'] })).toBe('DONE');
  });
  it('puts problems first', () => {
    expect(nextStep({ ...base, statuses: ['MISSING', 'REJECTED'] })).toBe('FIX_REJECTED');
    expect(nextStep({ ...base, vehicleCount: 0, statuses: ['EXPIRED'] })).toBe('RENEW_EXPIRED');
    expect(nextStep({ ...base, statuses: ['SUSPENDED', 'REJECTED'] })).toBe('SUSPENDED');
  });
});
