import { createHash } from 'node:crypto';
import { VerificationService } from '../../src/modules/verification/verification.service.js';
import { bootApp, enabled, randomRegistration, type Harness } from './harness.js';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const nextYear = `${new Date().getFullYear() + 1}-06-30`;

describe.skipIf(!enabled)('vehicles & verification (integration)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await bootApp();
  });
  afterAll(async () => {
    await h?.app.close();
  });
  beforeEach(async () => {
    await h.redis.flushdb();
  });

  const car = () => ({ type: 'CAR', make: 'Maruti Suzuki', model: 'Swift', colour: 'White', registrationNumber: randomRegistration(), seatCapacity: 3 });

  /** Runs the two-step upload exactly as the mobile app does. */
  async function upload(
    s: { auth: string },
    opts: { type: string; vehicleId?: string; bytes: Buffer; mimeType: string; expiresAt?: string | null; putBytes?: Buffer },
  ) {
    const intent = await h.http()
      .post('/api/v1/documents/uploads')
      .set('Authorization', s.auth)
      .send({ type: opts.type, vehicleId: opts.vehicleId ?? null, mimeType: opts.mimeType, sizeBytes: opts.bytes.length, sha256: sha256(opts.bytes) })
      .expect(201);
    const put = await fetch(intent.body.uploadUrl, { method: 'PUT', headers: intent.body.headers, body: new Uint8Array(opts.putBytes ?? opts.bytes) });
    const complete = await h.http()
      .post('/api/v1/documents')
      .set('Authorization', s.auth)
      .send({ uploadId: intent.body.uploadId, expiresAt: opts.expiresAt ?? null });
    return { intent: intent.body, putStatus: put.status, complete };
  }

  describe('vehicles', () => {
    it('normalises registration numbers and prevents the same vehicle being added twice', async () => {
      const a = await h.onboard();
      const reg = randomRegistration();
      const spaced = `${reg.slice(0, 2)}-${reg.slice(2, 4)} ${reg.slice(4, 6)} ${reg.slice(6)}`;
      const v = await h.http().post('/api/v1/vehicles').set('Authorization', a.auth).send({ ...car(), registrationNumber: spaced }).expect(201);
      expect(v.body).toMatchObject({ registrationNumber: reg, verificationStatus: 'PENDING' });

      const b = await h.onboard();
      const dup = await h.http().post('/api/v1/vehicles').set('Authorization', b.auth).send({ ...car(), registrationNumber: reg }).expect(409);
      expect(dup.body.error.code).toBe('VEHICLE_ALREADY_REGISTERED');
    });

    it('applies city seat limits and bike rules', async () => {
      const a = await h.onboard();
      const r = await h.http().post('/api/v1/vehicles').set('Authorization', a.auth).send({ ...car(), seatCapacity: 6 }).expect(422);
      expect(r.body.error.code).toBe('SEATS_EXCEED_POLICY');
      await h.http().post('/api/v1/vehicles').set('Authorization', a.auth).send({ ...car(), type: 'BIKE', seatCapacity: 2 }).expect(400);
    });

    it("hides other people's vehicles", async () => {
      const a = await h.onboard();
      const v = await h.http().post('/api/v1/vehicles').set('Authorization', a.auth).send(car()).expect(201);
      const b = await h.onboard();
      await h.http().get(`/api/v1/vehicles/${v.body.id}`).set('Authorization', b.auth).expect(404);
      await h.http().patch(`/api/v1/vehicles/${v.body.id}`).set('Authorization', b.auth).send({ colour: 'Red' }).expect(404);
      await h.http().delete(`/api/v1/vehicles/${v.body.id}`).set('Authorization', b.auth).expect(404);
      await h.http().get('/api/v1/vehicles').set('Authorization', b.auth).expect(200, []);
    });
  });

  describe('documents', () => {
    it('uploads directly to storage and queues the document for review', async () => {
      const a = await h.onboard();
      const { putStatus, complete } = await upload(a, { type: 'IDENTITY_AADHAAR', bytes: PDF, mimeType: 'application/pdf' });
      expect(putStatus).toBe(200);
      expect(complete.status).toBe(201);
      expect(complete.body).toMatchObject({ type: 'IDENTITY_AADHAAR', status: 'PENDING', scanStatus: 'PENDING' });

      const overview = await h.http().get('/api/v1/verification').set('Authorization', a.auth).expect(200);
      expect(overview.body).toMatchObject({ city: { slug: 'kochi' }, identity: { status: 'PENDING' }, canOfferRides: false });

      const file = await h.http().get(`/api/v1/documents/${complete.body.id}/file`).set('Authorization', a.auth).expect(200);
      const download = await fetch(file.body.url);
      expect(Buffer.from(await download.arrayBuffer()).equals(PDF)).toBe(true);
    });

    it('rejects bytes that differ from what was declared', async () => {
      const a = await h.onboard();
      const { putStatus, complete } = await upload(a, { type: 'IDENTITY_PAN', bytes: PDF, mimeType: 'application/pdf', putBytes: Buffer.from('%PDF-1.7 tampered!') });
      expect(putStatus).toBeGreaterThanOrEqual(400);
      expect(complete.status).toBe(409);
      expect(complete.body.error.code).toBe('UPLOAD_NOT_RECEIVED');
    });

    it('rejects files whose real type does not match', async () => {
      const a = await h.onboard();
      const html = Buffer.from('<html><script>alert(1)</script></html>');
      const { putStatus, complete } = await upload(a, { type: 'IDENTITY_PAN', bytes: html, mimeType: 'application/pdf' });
      expect(putStatus).toBe(200);
      expect(complete.status).toBe(422);
      expect(complete.body.error.code).toBe('FILE_REJECTED');
      expect(await h.prisma.document.count({ where: { userId: a.user.id } })).toBe(0);
    });

    it("can't complete or read someone else's upload", async () => {
      const a = await h.onboard();
      const b = await h.onboard();
      const intent = await h.http()
        .post('/api/v1/documents/uploads')
        .set('Authorization', a.auth)
        .send({ type: 'IDENTITY_PAN', mimeType: 'application/pdf', sizeBytes: PDF.length, sha256: sha256(PDF) })
        .expect(201);
      await fetch(intent.body.uploadUrl, { method: 'PUT', headers: intent.body.headers, body: new Uint8Array(PDF) });
      await h.http().post('/api/v1/documents').set('Authorization', b.auth).send({ uploadId: intent.body.uploadId }).expect(404);
      const done = await h.http().post('/api/v1/documents').set('Authorization', a.auth).send({ uploadId: intent.body.uploadId }).expect(201);
      await h.http().get(`/api/v1/documents/${done.body.id}/file`).set('Authorization', b.auth).expect(404);
    });

    it('validates scope and expiry', async () => {
      const a = await h.onboard();
      const v = await h.http().post('/api/v1/vehicles').set('Authorization', a.auth).send(car()).expect(201);
      const noVehicle = await h.http()
        .post('/api/v1/documents/uploads')
        .set('Authorization', a.auth)
        .send({ type: 'INSURANCE', mimeType: 'image/png', sizeBytes: PNG.length, sha256: sha256(PNG) })
        .expect(422);
      expect(noVehicle.body.error.code).toBe('VEHICLE_REQUIRED');
      const missingExpiry = await upload(a, { type: 'INSURANCE', vehicleId: v.body.id, bytes: PNG, mimeType: 'image/png' });
      expect(missingExpiry.complete.status).toBe(422);
      expect(missingExpiry.complete.body.error.code).toBe('EXPIRY_REQUIRED');
    });
  });

  it('approves a driver once every required document is approved, and expires them later', async () => {
    const a = await h.onboard();
    const v = await h.http().post('/api/v1/vehicles').set('Authorization', a.auth).send(car()).expect(201);
    const uploads = [
      await upload(a, { type: 'IDENTITY_PASSPORT', bytes: PDF, mimeType: 'application/pdf' }),
      await upload(a, { type: 'DRIVING_LICENCE', bytes: PNG, mimeType: 'image/png', expiresAt: nextYear }),
      await upload(a, { type: 'REGISTRATION_CERTIFICATE', vehicleId: v.body.id, bytes: PDF, mimeType: 'application/pdf' }),
      await upload(a, { type: 'INSURANCE', vehicleId: v.body.id, bytes: PNG, mimeType: 'image/png', expiresAt: nextYear }),
      await upload(a, { type: 'PUC', vehicleId: v.body.id, bytes: PDF, mimeType: 'application/pdf', expiresAt: nextYear }),
    ];
    for (const u of uploads) expect(u.complete.status).toBe(201);

    const admin = await h.prisma.adminUser.upsert({
      where: { email: 'reviewer@test.tripmate' },
      create: { email: 'reviewer@test.tripmate', name: 'Test reviewer', passwordHash: 'x', role: 'VERIFICATION_AGENT' },
      update: {},
    });
    const verification = h.app.get(VerificationService);

    // One rejection keeps the driver from offering rides.
    await verification.review(uploads[0]!.complete.body.id, 'REJECTED', admin.id, 'Photo is blurry');
    let o = (await h.http().get('/api/v1/verification').set('Authorization', a.auth)).body;
    expect(o).toMatchObject({ driverStatus: 'REJECTED', canOfferRides: false, identity: { document: { rejectionReason: 'Photo is blurry' } } });

    const again = await upload(a, { type: 'IDENTITY_PASSPORT', bytes: PNG, mimeType: 'image/png' });
    for (const id of [again.complete.body.id, ...uploads.slice(1).map((u) => u.complete.body.id)]) {
      await verification.review(id, 'APPROVED', admin.id);
    }
    o = (await h.http().get('/api/v1/verification').set('Authorization', a.auth)).body;
    expect(o).toMatchObject({ driverStatus: 'APPROVED', canOfferRides: true, vehicles: [{ status: 'APPROVED' }] });
    expect((await h.http().get('/api/v1/me').set('Authorization', a.auth)).body.verification).toEqual({ identity: 'APPROVED', driver: 'APPROVED' });

    // A year later the insurance lapses: the vehicle can no longer be used.
    await h.prisma.document.updateMany({ where: { userId: a.user.id, type: 'INSURANCE' }, data: { expiresAt: new Date('2020-01-01') } });
    expect(await verification.expireDue()).toBeGreaterThanOrEqual(1);
    o = (await h.http().get('/api/v1/verification').set('Authorization', a.auth)).body;
    expect(o).toMatchObject({ driverStatus: 'APPROVED', canOfferRides: false, vehicles: [{ status: 'EXPIRED' }] });
  });
});
