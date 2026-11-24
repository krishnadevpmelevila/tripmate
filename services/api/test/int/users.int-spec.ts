import { bootApp, enabled, randomPhone, type Harness } from './harness.js';

describe.skipIf(!enabled)('profile & personal data (integration)', () => {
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

  describe('profile', () => {
    it('requires a first name to create the profile, then accepts partial updates', async () => {
      const s = await h.signIn();
      const r1 = await h.http().patch('/api/v1/me').set('Authorization', s.auth).send({ bio: 'Hi' }).expect(422);
      expect(r1.body.error.code).toBe('PROFILE_INCOMPLETE');
      // Role and language don't need a profile.
      await h.http().patch('/api/v1/me').set('Authorization', s.auth).send({ rolePreference: 'BOTH' }).expect(200);

      const r2 = await h.http()
        .patch('/api/v1/me')
        .set('Authorization', s.auth)
        .send({ firstName: 'അഞ്ജലി', gender: 'FEMALE', sameGenderRidesOnly: true, homeCitySlug: 'kochi' })
        .expect(200);
      expect(r2.body).toMatchObject({
        rolePreference: 'BOTH',
        homeCity: { slug: 'kochi' },
        profile: { firstName: 'അഞ്ജലി', gender: 'FEMALE', sameGenderRidesOnly: true },
      });
    });

    it('rejects unknown cities and unexpected fields', async () => {
      const s = await h.signIn();
      const r = await h.http().patch('/api/v1/me').set('Authorization', s.auth).send({ homeCitySlug: 'mumbai' }).expect(422);
      expect(r.body.error.code).toBe('CITY_NOT_AVAILABLE');
      // Unknown keys (e.g. trying to set status) are stripped, never applied.
      await h.http().patch('/api/v1/me').set('Authorization', s.auth).send({ rolePreference: 'DRIVER', status: 'BANNED', phone: '+919999999999' }).expect(200);
      const me = await h.prisma.user.findUniqueOrThrow({ where: { id: s.user.id } });
      expect(me.status).toBe('ACTIVE');
      expect(me.phone).toBe(s.phone);
    });
  });

  describe('saved places', () => {
    const home = { label: 'HOME', address: 'Flat 4B, Periyar Residency, Aluva', locality: 'Aluva', lat: 10.1076, lng: 76.3516 };

    it('encrypts the address at rest and returns it only to the owner', async () => {
      const a = await h.onboard();
      const created = await h.http().post('/api/v1/me/saved-locations').set('Authorization', a.auth).send(home).expect(201);
      expect(created.body).toMatchObject({ label: 'HOME', address: home.address, locality: 'Aluva' });

      const row = await h.prisma.savedLocation.findUniqueOrThrow({ where: { id: created.body.id } });
      expect(row.addressCiphertext).toMatch(/^v1\./);
      expect(row.addressCiphertext).not.toContain('Periyar');

      const b = await h.onboard();
      await h.http().get('/api/v1/me/saved-locations').set('Authorization', b.auth).expect(200, []);
      await h.http().patch(`/api/v1/me/saved-locations/${created.body.id}`).set('Authorization', b.auth).send({ locality: 'Elsewhere' }).expect(404);
      await h.http().delete(`/api/v1/me/saved-locations/${created.body.id}`).set('Authorization', b.auth).expect(404);
      await h.http().delete(`/api/v1/me/saved-locations/${created.body.id}`).set('Authorization', a.auth).expect(204);
    });

    it('allows one home and one office', async () => {
      const a = await h.onboard();
      await h.http().post('/api/v1/me/saved-locations').set('Authorization', a.auth).send(home).expect(201);
      const r = await h.http().post('/api/v1/me/saved-locations').set('Authorization', a.auth).send(home).expect(409);
      expect(r.body.error.code).toBe('SAVED_LOCATION_LABEL_TAKEN');
      await h.http().post('/api/v1/me/saved-locations').set('Authorization', a.auth).send({ ...home, label: 'OTHER', customName: 'Gym' }).expect(201);
      await h.http().post('/api/v1/me/saved-locations').set('Authorization', a.auth).send({ ...home, label: 'OTHER', customName: 'Parents' }).expect(201);
    });
  });

  describe('emergency contacts', () => {
    it('requires step-up, refuses your own number, and is private', async () => {
      const a = await h.onboard();
      const contact = { name: 'Amma', phone: randomPhone(), relationship: 'Mother' };
      const denied = await h.http().post('/api/v1/me/emergency-contacts').set('Authorization', a.auth).send(contact).expect(403);
      expect(denied.body.error.code).toBe('STEP_UP_REQUIRED');

      await h.stepUp(a);
      await h.http().post('/api/v1/me/emergency-contacts').set('Authorization', a.auth).send({ ...contact, phone: a.phone }).expect(422);
      const created = await h.http().post('/api/v1/me/emergency-contacts').set('Authorization', a.auth).send(contact).expect(201);
      expect(created.body).toMatchObject({ name: 'Amma', notifyOnSos: true });

      const b = await h.onboard();
      await h.stepUp(b);
      await h.http().patch(`/api/v1/me/emergency-contacts/${created.body.id}`).set('Authorization', b.auth).send({ name: 'Hacked' }).expect(404);
      await h.http().delete(`/api/v1/me/emergency-contacts/${created.body.id}`).set('Authorization', b.auth).expect(404);
    });
  });

  describe('blocking', () => {
    it('blocks and unblocks other members', async () => {
      const a = await h.onboard('Anjali');
      const b = await h.onboard('Rahul');
      await h.http().put(`/api/v1/me/blocks/${a.user.id}`).set('Authorization', a.auth).expect(422);
      await h.http().put(`/api/v1/me/blocks/${b.user.id}`).set('Authorization', a.auth).expect(204);
      await h.http().put(`/api/v1/me/blocks/${b.user.id}`).set('Authorization', a.auth).expect(204);
      const list = await h.http().get('/api/v1/me/blocks').set('Authorization', a.auth).expect(200);
      expect(list.body).toEqual([expect.objectContaining({ userId: b.user.id, firstName: 'Rahul' })]);
      await h.http().delete(`/api/v1/me/blocks/${b.user.id}`).set('Authorization', a.auth).expect(204);
      await h.http().get('/api/v1/me/blocks').set('Authorization', a.auth).expect(200, []);
    });
  });

  describe('anonymisation', () => {
    it('removes personal data after the grace period but keeps the row', async () => {
      const s = await h.onboard('Leaving');
      await h.http()
        .post('/api/v1/me/saved-locations')
        .set('Authorization', s.auth)
        .send({ label: 'HOME', locality: 'Aluva', lat: 10.1, lng: 76.35, address: 'Somewhere' })
        .expect(201);
      await h.stepUp(s);
      await h.http().delete('/api/v1/me').set('Authorization', s.auth).expect(200);
      await h.prisma.user.update({ where: { id: s.user.id }, data: { deletionRequestedAt: new Date(Date.now() - 31 * 86_400_000) } });

      const { AccountDeletionService } = await import('../../src/modules/users/account-deletion.service.js');
      await h.app.get(AccountDeletionService).anonymiseDue();

      const u = await h.prisma.user.findUniqueOrThrow({ where: { id: s.user.id }, include: { profile: true, savedLocations: true, sessions: true } });
      expect(u).toMatchObject({ status: 'DELETED', phone: `deleted:${s.user.id}`, email: null });
      expect(u.profile?.firstName).toBe('Deleted user');
      expect(u.savedLocations).toHaveLength(0);
      expect(u.sessions).toHaveLength(0);
      // The number is free for a new account.
      await h.redis.flushdb();
      const fresh = await h.signIn(s.phone);
      expect(fresh.isNewUser).toBe(true);
      expect(fresh.user.id).not.toBe(s.user.id);
    });
  });
});
