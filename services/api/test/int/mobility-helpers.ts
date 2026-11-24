import { VerificationService } from '../../src/modules/verification/verification.service.js';
import { randomRegistration, type Harness } from './harness.js';

export const ALUVA = { label: 'Aluva Metro Station', lat: 10.1094, lng: 76.3497 };
export const INFOPARK = { label: 'Infopark Phase 1', lat: 10.0103, lng: 76.3626 };
/** ~200 m east of the Aluva → Infopark line, 5% of the way along. */
export const NEAR_ALUVA = { label: 'Near Aluva', lat: 10.10445, lng: 76.3522 };

export const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

export async function setKochiPolicy(h: Harness, data: Record<string, unknown>) {
  const city = await h.prisma.city.findUniqueOrThrow({ where: { slug: 'kochi' } });
  await h.prisma.cityPolicy.update({ where: { cityId: city.id }, data });
}

/** A signed-in, fully verified driver with an approved car, in the pilot. */
export async function makeDriver(h: Harness, opts: { gender?: 'FEMALE' | 'MALE'; seats?: number; name?: string } = {}) {
  const s = await h.onboard(opts.name ?? 'Driver');
  if (opts.gender) await h.http().patch('/api/v1/me').set('Authorization', s.auth).send({ gender: opts.gender }).expect(200);
  await h.prisma.user.update({ where: { id: s.user.id }, data: { isPilotParticipant: true } });
  const v = await h.http()
    .post('/api/v1/vehicles')
    .set('Authorization', s.auth)
    .send({ type: 'CAR', make: 'Maruti Suzuki', model: 'Swift', colour: 'White', registrationNumber: randomRegistration(), seatCapacity: opts.seats ?? 3 })
    .expect(201);
  const nextYear = new Date(Date.now() + 365 * 86_400_000);
  const docs = [
    { type: 'IDENTITY_AADHAAR', vehicleId: null, expiresAt: null },
    { type: 'DRIVING_LICENCE', vehicleId: null, expiresAt: nextYear },
    { type: 'REGISTRATION_CERTIFICATE', vehicleId: v.body.id, expiresAt: null },
    { type: 'INSURANCE', vehicleId: v.body.id, expiresAt: nextYear },
    { type: 'PUC', vehicleId: v.body.id, expiresAt: nextYear },
  ] as const;
  for (const d of docs) {
    await h.prisma.document.create({
      data: { userId: s.user.id, vehicleId: d.vehicleId, type: d.type, storageKey: `test/${s.user.id}/${d.type}`, mimeType: 'application/pdf', sizeBytes: 1, sha256: '0'.repeat(64), status: 'APPROVED', expiresAt: d.expiresAt },
    });
  }
  await h.app.get(VerificationService).recompute(s.user.id);
  return { ...s, vehicleId: v.body.id as string };
}

export async function makePassenger(h: Harness, opts: { gender?: 'FEMALE' | 'MALE'; sameGenderOnly?: boolean; name?: string } = {}) {
  const s = await h.onboard(opts.name ?? 'Passenger');
  await h.prisma.user.update({ where: { id: s.user.id }, data: { isPilotParticipant: true } });
  if (opts.gender) {
    await h.http().patch('/api/v1/me').set('Authorization', s.auth).send({ gender: opts.gender, sameGenderRidesOnly: !!opts.sameGenderOnly }).expect(200);
  }
  return s;
}

export function publish(h: Harness, driver: { auth: string; vehicleId: string }, overrides: Record<string, unknown> = {}) {
  return h.http()
    .post('/api/v1/ride-offers')
    .set('Authorization', driver.auth)
    .send({
      vehicleId: driver.vehicleId,
      origin: ALUVA,
      destination: INFOPARK,
      schedule: { type: 'ONE_OFF', departureAt: minutesFromNow(120) },
      seatsOffered: 3,
      ...overrides,
    });
}

export function search(h: Harness, passenger: { auth: string }, departAt: string, overrides: Record<string, unknown> = {}) {
  return h.http()
    .post('/api/v1/search')
    .set('Authorization', passenger.auth)
    .send({ origin: NEAR_ALUVA, destination: INFOPARK, departAt, flexibilityMinutes: 30, ...overrides });
}
