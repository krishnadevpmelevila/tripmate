import type { Server } from 'node:http';
import { io } from 'socket.io-client';
import { BookingsService } from '../../src/modules/bookings/bookings.service.js';
import { bootApp, enabled, randomRegistration, type Harness } from './harness.js';
import { ALUVA, INFOPARK, makeDriver, makePassenger, minutesFromNow, publish, search, setKochiPolicy } from './mobility-helpers.js';

describe.skipIf(!enabled)('core mobility (integration)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await bootApp();
    await setKochiPolicy(h, { bookingMode: 'PUBLIC', costSharingEnabled: true, costShareMaxPerKmCar: 8, costShareMaxPerKmBike: 4, costShareRoundTo: 5, bikePoolingEnabled: false });
  });
  afterAll(async () => {
    if (h) await setKochiPolicy(h, { bookingMode: 'DISABLED', costSharingEnabled: false, costShareMaxPerKmCar: null, costShareMaxPerKmBike: null });
    await h?.app.close();
  });
  beforeEach(async () => {
    await h.redis.flushdb();
  });

  describe('publishing rides', () => {
    it('is closed while the city has ride sharing disabled', async () => {
      const d = await makeDriver(h);
      await setKochiPolicy(h, { bookingMode: 'DISABLED' });
      try {
        const r = await publish(h, d).expect(403);
        expect(r.body.error.code).toBe('RIDE_SHARING_NOT_OPEN');
      } finally {
        await setKochiPolicy(h, { bookingMode: 'PUBLIC' });
      }
    });

    it('limits pilot cities to pilot members', async () => {
      const d = await makeDriver(h);
      await h.prisma.user.update({ where: { id: d.user.id }, data: { isPilotParticipant: false } });
      await setKochiPolicy(h, { bookingMode: 'PILOT' });
      try {
        expect((await publish(h, d).expect(403)).body.error.code).toBe('PILOT_ONLY');
      } finally {
        await setKochiPolicy(h, { bookingMode: 'PUBLIC' });
      }
    });

    it('requires verification', async () => {
      const s = await h.onboard();
      const v = await h.http().post('/api/v1/vehicles').set('Authorization', s.auth).send({ type: 'CAR', make: 'X', model: 'Y', colour: 'Z', registrationNumber: randomRegistration(), seatCapacity: 2 }).expect(201);
      const r = await publish(h, { auth: s.auth, vehicleId: v.body.id }).expect(403);
      expect(r.body.error.code).toBe('DRIVER_NOT_VERIFIED');
    });

    it('enforces service area, seats and the cost-sharing cap', async () => {
      const d = await makeDriver(h);
      const far = { label: 'Thrissur', lat: 10.5276, lng: 76.2144 };
      expect((await publish(h, d, { destination: far }).expect(422)).body.error.code).toBe('OUTSIDE_SERVICE_AREA');
      expect((await publish(h, d, { seatsOffered: 5 }).expect(422)).body.error.code).toBe('TOO_MANY_SEATS');
      const over = await publish(h, d, { contributionPerSeat: 500 }).expect(422);
      expect(over.body.error.code).toBe('CONTRIBUTION_ABOVE_CAP');
      const cap = over.body.error.details.maxPerSeat as number;
      expect(cap).toBeGreaterThan(0);
      const ok = await publish(h, d, { contributionPerSeat: cap }).expect(201);
      expect(ok.body.contributionPerSeat).toEqual({ amount: cap, currency: 'INR' });
      // A second ride at the same time clashes.
      expect((await publish(h, d).expect(409)).body.error.code).toBe('TRIP_OVERLAP');
    });

    it('generates trips for a recurring ride in the city timezone', async () => {
      const d = await makeDriver(h);
      const r = await publish(h, d, {
        schedule: { type: 'RECURRING', days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], departureTime: '07:30', startDate: new Date().toISOString().slice(0, 10) },
      }).expect(201);
      expect(r.body.upcomingTrips.length).toBeGreaterThanOrEqual(9);
      for (const t of r.body.upcomingTrips) {
        // 07:30 IST is 02:00 UTC.
        expect(new Date(t.departureAt).toISOString().slice(11, 16)).toBe('02:00');
      }
    });
  });

  describe('search', () => {
    it('finds and explains a ride along the route', async () => {
      const d = await makeDriver(h, { name: 'Rahul' });
      const offer = await publish(h, d, { contributionPerSeat: 20 }).expect(201);
      const p = await makePassenger(h);
      const res = await search(h, p, minutesFromNow(122)).expect(200);
      const hit = res.body.results.find((r: { tripId: string }) => r.tripId === offer.body.upcomingTrips[0].id);
      expect(hit).toBeDefined();
      expect(hit.score).toBeGreaterThanOrEqual(60);
      expect(hit.reasons).toEqual(expect.arrayContaining(['Similar route', 'Verified driver']));
      expect(hit.pickup.walkMeters).toBeGreaterThan(100);
      expect(hit.pickup.walkMeters).toBeLessThan(400);
      expect(hit.driver).toMatchObject({ firstName: 'Rahul' });
      expect(hit.driver).not.toHaveProperty('phone');
      expect(hit.vehicle.registration).toContain('•');
      expect(hit.contribution.amount).toBeGreaterThan(0);
      expect(res.body.approximateRouting).toBe(true);
    });

    it('ignores rides going the other way', async () => {
      const d = await makeDriver(h);
      const offer = await publish(h, d, { origin: INFOPARK, destination: ALUVA }).expect(201);
      const p = await makePassenger(h);
      const res = await search(h, p, minutesFromNow(122)).expect(200);
      expect(res.body.results.map((r: { tripId: string }) => r.tripId)).not.toContain(offer.body.upcomingTrips[0].id);
    });

    it('hides blocked members and respects same-gender preferences', async () => {
      const d = await makeDriver(h, { gender: 'MALE' });
      const offer = await publish(h, d).expect(201);
      const tripId = offer.body.upcomingTrips[0].id;
      const ids = async (p: { auth: string }) => (await search(h, p, minutesFromNow(122)).expect(200)).body.results.map((r: { tripId: string }) => r.tripId);

      const blocker = await makePassenger(h);
      expect(await ids(blocker)).toContain(tripId);
      await h.http().put(`/api/v1/me/blocks/${d.user.id}`).set('Authorization', blocker.auth).expect(204);
      expect(await ids(blocker)).not.toContain(tripId);

      const woman = await makePassenger(h, { gender: 'FEMALE', sameGenderOnly: true });
      expect(await ids(woman)).not.toContain(tripId);
    });
  });

  describe('booking', () => {
    async function bookable(seats = 3, contribution: number | null = 20) {
      const d = await makeDriver(h, { seats });
      const offer = await publish(h, d, { seatsOffered: seats, contributionPerSeat: contribution }).expect(201);
      return { d, tripId: offer.body.upcomingTrips[0].id as string };
    }
    /** Searches, then requests the given trip. Asserts the expected status and returns the response. */
    async function request(p: { auth: string }, tripId: string, status = 201) {
      const res = await search(h, p, minutesFromNow(122)).expect(200);
      const hit = res.body.results.find((r: { tripId: string }) => r.tripId === tripId);
      expect(hit).toBeDefined();
      return h.http().post('/api/v1/bookings').set('Authorization', p.auth).send({ matchId: hit.matchId, message: 'Near the bakery' }).expect(status);
    }

    it('runs request → accept → confirm, revealing the registration only once confirmed', async () => {
      const { d, tripId } = await bookable();
      const p = await makePassenger(h);
      const req = await request(p, tripId);
      expect(req.body).toMatchObject({ status: 'REQUESTED', viewerRole: 'PASSENGER' });
      expect(req.body.contribution.amount).toBeGreaterThan(0);

      const trip = await h.http().get(`/api/v1/trips/${tripId}`).set('Authorization', d.auth).expect(200);
      expect(trip.body.requests).toEqual([expect.objectContaining({ bookingId: req.body.id, messageToDriver: 'Near the bakery' })]);

      const accepted = await h.http().post(`/api/v1/bookings/${req.body.id}/accept`).set('Authorization', d.auth).expect(200);
      expect(accepted.body.status).toBe('ACCEPTED');
      expect((await h.http().get(`/api/v1/bookings/${req.body.id}`).set('Authorization', p.auth)).body.trip.vehicle.registration).toContain('•');

      const confirmed = await h.http().post(`/api/v1/bookings/${req.body.id}/confirm`).set('Authorization', p.auth).expect(200);
      expect(confirmed.body.status).toBe('CONFIRMED');
      expect(confirmed.body.trip.vehicle.registration).not.toContain('•');
      expect(confirmed.body.events.map((e: { status: string }) => e.status)).toEqual(['REQUESTED', 'ACCEPTED', 'CONFIRMED']);
      expect(confirmed.body.conversationId).toBeTruthy();
      expect((await h.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsBooked).toBe(1);
    });

    it('confirms automatically when no money is involved', async () => {
      const { d, tripId } = await bookable(3, null);
      const p = await makePassenger(h);
      const req = await request(p, tripId);
      expect(req.body.contribution).toBeNull();
      const res = await h.http().post(`/api/v1/bookings/${req.body.id}/accept`).set('Authorization', d.auth).expect(200);
      expect(res.body.status).toBe('CONFIRMED');
    });

    it('never overbooks, even when the driver accepts everyone at once', async () => {
      const { d, tripId } = await bookable(2);
      const passengers = await Promise.all(Array.from({ length: 6 }, () => makePassenger(h)));
      const bookings = [];
      for (const p of passengers) bookings.push((await request(p, tripId)).body.id as string);
      const results = await Promise.all(bookings.map((id) => h.http().post(`/api/v1/bookings/${id}/accept`).set('Authorization', d.auth)));
      expect(results.filter((r) => r.status === 200)).toHaveLength(2);
      for (const r of results.filter((r) => r.status !== 200)) expect(r.body.error.code).toBe('NO_SEATS_LEFT');
      expect((await h.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsBooked).toBe(2);

      // A cancellation frees the seat for someone else.
      const acceptedId = bookings[results.findIndex((r) => r.status === 200)]!;
      const owner = passengers[bookings.indexOf(acceptedId)]!;
      await h.http().post(`/api/v1/bookings/${acceptedId}/cancel`).set('Authorization', owner.auth).send({ reason: 'PASSENGER_PLANS_CHANGED' }).expect(200);
      const waiting = bookings.find((id, i) => results[i]!.status !== 200)!;
      await h.http().post(`/api/v1/bookings/${waiting}/accept`).set('Authorization', d.auth).expect(200);
      expect((await h.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsBooked).toBe(2);
    });

    it('keeps bookings private to their passenger and driver', async () => {
      const { d, tripId } = await bookable();
      const p = await makePassenger(h);
      const other = await makeDriver(h);
      const stranger = await makePassenger(h);
      const req = await request(p, tripId);
      await h.http().get(`/api/v1/bookings/${req.body.id}`).set('Authorization', stranger.auth).expect(404);
      await h.http().post(`/api/v1/bookings/${req.body.id}/accept`).set('Authorization', other.auth).expect(404);
      await h.http().post(`/api/v1/bookings/${req.body.id}/accept`).set('Authorization', p.auth).expect(404);
      await h.http().get(`/api/v1/trips/${tripId}`).set('Authorization', p.auth).expect(404);
      await h.http().get(`/api/v1/bookings/${req.body.id}`).set('Authorization', d.auth).expect(200);
      // The trip no longer appears in this passenger's search once booked.
      const again = await search(h, p, minutesFromNow(122)).expect(200);
      expect(again.body.results.map((r: { tripId: string }) => r.tripId)).not.toContain(tripId);
    });

    it('expires requests nobody answered', async () => {
      const { tripId } = await bookable();
      const p = await makePassenger(h);
      const req = await request(p, tripId);
      await h.prisma.booking.update({ where: { id: req.body.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await h.app.get(BookingsService).expireStale()).toBeGreaterThanOrEqual(1);
      expect((await h.http().get(`/api/v1/bookings/${req.body.id}`).set('Authorization', p.auth)).body.status).toBe('EXPIRED');
    });
  });

  describe('trip day', () => {
    it('runs a whole trip with live location, chat and ratings', async () => {
      const d = await makeDriver(h);
      const offer = await publish(h, d, { schedule: { type: 'ONE_OFF', departureAt: minutesFromNow(15) }, contributionPerSeat: null }).expect(201);
      const tripId = offer.body.upcomingTrips[0].id;
      const p = await makePassenger(h);
      const stranger = await makePassenger(h);
      const res = await search(h, p, minutesFromNow(17)).expect(200);
      const hit = res.body.results.find((r: { tripId: string }) => r.tripId === tripId);
      const booking = (await h.http().post('/api/v1/bookings').set('Authorization', p.auth).send({ matchId: hit.matchId }).expect(201)).body;
      const confirmed = (await h.http().post(`/api/v1/bookings/${booking.id}/accept`).set('Authorization', d.auth).expect(200)).body;

      // Chat masks contact details and is closed to outsiders.
      const msg = await h.http()
        .post(`/api/v1/conversations/${confirmed.conversationId}/messages`)
        .set('Authorization', p.auth)
        .send({ kind: 'TEXT', body: 'Call me on 98765 43210 if late' })
        .expect(201);
      expect(msg.body.body).toBe('Call me on [number hidden] if late');
      await h.http().get(`/api/v1/conversations/${confirmed.conversationId}/messages`).set('Authorization', stranger.auth).expect(404);

      // Location only once the trip is running.
      const sample = () => ({ lat: 10.1, lng: 76.35, recordedAt: new Date().toISOString() });
      await h.http().post(`/api/v1/trips/${tripId}/location`).set('Authorization', d.auth).send(sample()).expect(403);
      await h.http().post(`/api/v1/trips/${tripId}/start`).set('Authorization', d.auth).expect(200);
      await h.http().post(`/api/v1/trips/${tripId}/location`).set('Authorization', d.auth).send(sample()).expect(204);
      await h.http().post(`/api/v1/trips/${tripId}/location`).set('Authorization', d.auth).send(sample()).expect(429);
      expect((await h.http().get(`/api/v1/trips/${tripId}/location`).set('Authorization', p.auth).expect(200)).body).toMatchObject({ lat: 10.1 });
      await h.http().get(`/api/v1/trips/${tripId}/location`).set('Authorization', stranger.auth).expect(404);
      await h.http().post(`/api/v1/trips/${tripId}/location`).set('Authorization', p.auth).send(sample()).expect(404);

      for (const step of ['arrived', 'picked-up', 'dropped-off']) {
        await h.http().post(`/api/v1/trips/${tripId}/bookings/${booking.id}/${step}`).set('Authorization', d.auth).expect(200);
      }
      const done = await h.http().post(`/api/v1/trips/${tripId}/complete`).set('Authorization', d.auth).expect(200);
      expect(done.body.status).toBe('COMPLETED');

      await h.http().post(`/api/v1/bookings/${booking.id}/rating`).set('Authorization', p.auth).send({ stars: 5, tags: ['On time', 'Safe driving'] }).expect(201);
      await h.http().post(`/api/v1/bookings/${booking.id}/rating`).set('Authorization', p.auth).send({ stars: 4 }).expect(409);
      await h.http().post(`/api/v1/bookings/${booking.id}/rating`).set('Authorization', d.auth).send({ stars: 4 }).expect(201);
      await h.http().post(`/api/v1/bookings/${booking.id}/rating`).set('Authorization', stranger.auth).send({ stars: 1 }).expect(404);
      const driverProfile = await h.prisma.profile.findUniqueOrThrow({ where: { userId: d.user.id } });
      expect(Number(driverProfile.ratingAverage)).toBe(5);
      expect(driverProfile.completedTripsAsDriver).toBe(1);
      // One rating: the passenger must not be able to read their own stars back as "the average".
      const seen = await h.http().get(`/api/v1/bookings/${booking.id}`).set('Authorization', p.auth).expect(200);
      expect(seen.body.trip.driver).toMatchObject({ ratingAverage: null, ratingCount: 1 });
    });

    it('moves a trip the driver never started from upcoming to past', async () => {
      const d = await makeDriver(h);
      const offer = await publish(h, d).expect(201);
      const tripId = offer.body.upcomingTrips[0].id as string;
      const ids = async (when: string) =>
        ((await h.http().get(`/api/v1/trips?when=${when}`).set('Authorization', d.auth).expect(200)).body as { id: string }[]).map((t) => t.id);
      expect(await ids('upcoming')).toContain(tripId);
      // Slightly late is still upcoming (the driver can start late)…
      await h.prisma.trip.update({ where: { id: tripId }, data: { departureAt: new Date(Date.now() - 30 * 60_000) } });
      expect(await ids('upcoming')).toContain(tripId);
      // …but well past the grace period it no longer sits at the top of Home.
      await h.prisma.trip.update({ where: { id: tripId }, data: { departureAt: new Date(Date.now() - 2 * 3600_000) } });
      expect(await ids('upcoming')).not.toContain(tripId);
      expect(await ids('past')).toContain(tripId);
    });

    it('refuses to start long before departure', async () => {
      const d = await makeDriver(h);
      const offer = await publish(h, d).expect(201);
      const r = await h.http().post(`/api/v1/trips/${offer.body.upcomingTrips[0].id}/start`).set('Authorization', d.auth).expect(403);
      expect(r.body.error.code).toBe('TOO_EARLY');
    });

    it('cancels every booking when the driver cancels, and records why', async () => {
      const d = await makeDriver(h);
      const offer = await publish(h, d, { contributionPerSeat: null }).expect(201);
      const tripId = offer.body.upcomingTrips[0].id;
      const p = await makePassenger(h);
      const hit = (await search(h, p, minutesFromNow(122)).expect(200)).body.results.find((r: { tripId: string }) => r.tripId === tripId);
      const b = (await h.http().post('/api/v1/bookings').set('Authorization', p.auth).send({ matchId: hit.matchId }).expect(201)).body;
      await h.http().post(`/api/v1/bookings/${b.id}/accept`).set('Authorization', d.auth).expect(200);

      await h.http().post(`/api/v1/trips/${tripId}/cancel`).set('Authorization', d.auth).send({ reason: 'VEHICLE_ISSUE', note: 'Flat tyre' }).expect(200);
      const after = (await h.http().get(`/api/v1/bookings/${b.id}`).set('Authorization', p.auth)).body;
      expect(after.status).toBe('CANCELLED');
      expect(after.cancellation).toMatchObject({ by: 'DRIVER', reason: 'DRIVER_CANCELLED_TRIP', note: 'Flat tyre' });
      expect((await h.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsBooked).toBe(0);
      expect(await h.prisma.auditLog.count({ where: { action: 'trip.cancelled', entityId: tripId } })).toBe(1);
    });
  });

  describe('realtime', () => {
    it('pushes live location to participants only', async () => {
      const server = h.app.getHttpServer() as unknown as Server;
      if (!server.listening) await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = (server.address() as { port: number }).port;
      const d = await makeDriver(h);
      const offer = await publish(h, d, { schedule: { type: 'ONE_OFF', departureAt: minutesFromNow(15) }, contributionPerSeat: null }).expect(201);
      const tripId = offer.body.upcomingTrips[0].id;
      const p = await makePassenger(h);
      const stranger = await makePassenger(h);
      const hit = (await search(h, p, minutesFromNow(17)).expect(200)).body.results.find((r: { tripId: string }) => r.tripId === tripId);
      const b = (await h.http().post('/api/v1/bookings').set('Authorization', p.auth).send({ matchId: hit.matchId }).expect(201)).body;
      await h.http().post(`/api/v1/bookings/${b.id}/accept`).set('Authorization', d.auth).expect(200);
      await h.http().post(`/api/v1/trips/${tripId}/start`).set('Authorization', d.auth).expect(200);

      const connect = (token: string) => io(`http://127.0.0.1:${port}/rt`, { auth: { token }, transports: ['websocket'], forceNew: true });
      const ps = connect(p.accessToken);
      const ss = connect(stranger.accessToken);
      const bad = connect('not-a-token');
      try {
        const disconnected = new Promise<boolean>((resolve) => bad.on('disconnect', () => resolve(true)));
        await Promise.all([new Promise<void>((r) => ps.on('connect', () => r())), new Promise<void>((r) => ss.on('connect', () => r()))]);
        expect(await ps.emitWithAck('subscribe', { room: `trip:${tripId}` })).toEqual({ ok: true });
        expect(await ss.emitWithAck('subscribe', { room: `trip:${tripId}` })).toEqual({ ok: false });
        const received = new Promise<{ lat: number }>((resolve) => ps.on('trip.location', resolve));
        let strangerGot = false;
        ss.on('trip.location', () => (strangerGot = true));
        await h.http().post(`/api/v1/trips/${tripId}/location`).set('Authorization', d.auth).send({ lat: 10.09, lng: 76.351, recordedAt: new Date().toISOString() }).expect(204);
        expect((await received).lat).toBe(10.09);
        await new Promise((r) => setTimeout(r, 200));
        expect(strangerGot).toBe(false);
        expect(await disconnected).toBe(true);
      } finally {
        ps.close();
        ss.close();
        bad.close();
      }
    });
  });
});
