/**
 * Database invariant tests — run against a real PostgreSQL + PostGIS database with
 * migrations applied:
 *
 *   TEST_DATABASE_URL=postgresql://tripmate:tripmate@localhost:5432/tripmate_test npm run test:db
 *
 * Each test creates its own rows and cleans them up; nothing depends on seed data.
 * Skipped (with a notice) when TEST_DATABASE_URL is not set.
 */
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const url = process.env['TEST_DATABASE_URL'];
if (!url) console.warn('[db tests] TEST_DATABASE_URL not set — skipping database invariant tests');

// Aluva → HMT Jn → Kakkanad → Infopark, encoded polyline (precision 5).
const ROUTE = 'ovs|@gn`qMfgH~tCzfFsv@~a@k`C';

describe.skipIf(!url)('database invariants (PostGIS)', () => {
  let pool: pg.Pool;
  const ids = {
    city: randomUUID(),
    driver: randomUUID(),
    vehicle: randomUUID(),
    offer: randomUUID(),
  };
  const passengers = Array.from({ length: 10 }, () => randomUUID());

  const q = (sql: string, params: unknown[] = []) => pool.query(sql, params);

  async function newTrip(seatsTotal = 3): Promise<string> {
    const id = randomUUID();
    await q(
      `INSERT INTO trips (id, ride_offer_id, driver_id, vehicle_id, city_id, departure_at, departure_window_minutes,
         origin_label, origin_lat, origin_lng, destination_label, destination_lat, destination_lng,
         route_polyline, route_distance_meters, route_duration_seconds, pickup_radius_meters, max_detour_minutes,
         seats_total, updated_at)
       VALUES ($1,$2,$3,$4,$5, now() + interval '1 day', 10, 'Aluva', 10.1004, 76.3570, 'Infopark', 10.0103, 76.3626,
         $6, 14500, 1800, 800, 10, $7, now())`,
      [id, ids.offer, ids.driver, ids.vehicle, ids.city, ROUTE, seatsTotal],
    );
    return id;
  }

  /** The production seat-reservation statement (see docs/ARCHITECTURE.md §3.3). */
  const reserve = (tripId: string, seats = 1) =>
    q(
      `UPDATE trips SET seats_booked = seats_booked + $2, updated_at = now()
        WHERE id = $1 AND status = 'SCHEDULED' AND seats_booked + $2 <= seats_total`,
      [tripId, seats],
    );

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: url, max: 12 });
    await q(
      `INSERT INTO cities (id, slug, name, state, country_code, timezone, currency, locales, supported_vehicle_types,
         center_lat, center_lng, boundary_geojson, is_active, updated_at)
       VALUES ($1, $2, 'Test City', 'Kerala', 'IN', 'Asia/Kolkata', 'INR', '{en-IN}', '{CAR}', 10.0, 76.3,
         '{"type":"Polygon","coordinates":[[[76.2,9.9],[76.5,9.9],[76.5,10.2],[76.2,10.2],[76.2,9.9]]]}', false, now())`,
      [ids.city, `test-${ids.city.slice(0, 8)}`],
    );
    const phone = (n: number) =>
      `+9199${String(Date.now()).slice(-6)}${String(n).padStart(2, '0')}`;
    await q(`INSERT INTO users (id, phone, updated_at) VALUES ($1, $2, now())`, [
      ids.driver,
      phone(99),
    ]);
    for (const [i, p] of passengers.entries()) {
      await q(`INSERT INTO users (id, phone, updated_at) VALUES ($1, $2, now())`, [p, phone(i)]);
    }
    await q(
      `INSERT INTO vehicles (id, owner_id, type, make, model, colour, registration_number, seat_capacity, updated_at)
       VALUES ($1, $2, 'CAR', 'Maruti', 'Swift', 'White', $3, 3, now())`,
      [
        ids.vehicle,
        ids.driver,
        `KL07T${ids.vehicle
          .slice(0, 4)
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, 'X')}`,
      ],
    );
    await q(
      `INSERT INTO ride_offers (id, driver_id, vehicle_id, city_id, origin_label, origin_lat, origin_lng,
         destination_label, destination_lat, destination_lng, route_polyline, route_distance_meters,
         route_duration_seconds, departure_at, seats_offered, updated_at)
       VALUES ($1,$2,$3,$4,'Aluva',10.1004,76.3570,'Infopark',10.0103,76.3626,$5,14500,1800, now() + interval '1 day', 3, now())`,
      [ids.offer, ids.driver, ids.vehicle, ids.city, ROUTE],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    // booking_events/audit_logs are append-only, so tests never create rows there except the trigger test,
    // which runs inside a rolled-back transaction.
    await q(`DELETE FROM bookings WHERE trip_id IN (SELECT id FROM trips WHERE city_id = $1)`, [
      ids.city,
    ]);
    await q(`DELETE FROM trips WHERE city_id = $1`, [ids.city]);
    await q(`DELETE FROM ride_offers WHERE id = $1`, [ids.offer]);
    await q(`DELETE FROM vehicles WHERE id = $1`, [ids.vehicle]);
    await q(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [[ids.driver, ...passengers]]);
    await q(`DELETE FROM cities WHERE id = $1`, [ids.city]);
    await pool.end();
  });

  it('has PostGIS installed', async () => {
    const { rows } = await q(`SELECT postgis_lib_version() AS v`);
    expect(rows[0].v).toMatch(/^3\./);
  });

  it('generates geography columns from lat/lng, polylines and GeoJSON', async () => {
    const { rows } = await q(
      `SELECT ST_AsText(origin::geometry) AS origin, ST_NPoints(route_geom::geometry) AS points,
              ST_Length(route_geom) AS meters
         FROM ride_offers WHERE id = $1`,
      [ids.offer],
    );
    expect(rows[0].origin).toBe('POINT(76.357 10.1004)');
    expect(rows[0].points).toBeGreaterThanOrEqual(2);
    expect(Number(rows[0].meters)).toBeGreaterThan(1000);

    const city = await q(`SELECT ST_Area(boundary) > 0 AS ok FROM cities WHERE id = $1`, [
      ids.city,
    ]);
    expect(city.rows[0].ok).toBe(true);
  });

  it('finds trips passing near a point using the spatial index predicate', async () => {
    const trip = await newTrip();
    const { rows } = await q(
      `SELECT id FROM trips
        WHERE city_id = $1 AND ST_DWithin(route_geom, ST_SetSRID(ST_MakePoint(76.3570, 10.1004), 4326)::geography, 500)`,
      [ids.city],
    );
    expect(rows.map((r) => r.id)).toContain(trip);
  });

  describe('seat allocation', () => {
    it('rejects overbooking at the constraint level', async () => {
      const trip = await newTrip(2);
      await expect(q(`UPDATE trips SET seats_booked = 3 WHERE id = $1`, [trip])).rejects.toThrow(
        /trips_seats_not_overbooked/,
      );
      await expect(q(`UPDATE trips SET seats_booked = -1 WHERE id = $1`, [trip])).rejects.toThrow(
        /trips_seats_booked_non_negative/,
      );
    });

    it('never overbooks under concurrent reservations', async () => {
      const trip = await newTrip(3);
      const results = await Promise.all(Array.from({ length: 10 }, () => reserve(trip)));
      const succeeded = results.filter((r) => r.rowCount === 1).length;
      expect(succeeded).toBe(3);
      const { rows } = await q(`SELECT seats_booked FROM trips WHERE id = $1`, [trip]);
      expect(rows[0].seats_booked).toBe(3);
    });

    it('never overbooks with mixed multi-seat concurrent reservations', async () => {
      const trip = await newTrip(4);
      const sizes = [2, 2, 1, 3, 1, 2, 1, 1];
      const results = await Promise.all(sizes.map((n) => reserve(trip, n)));
      const reserved = results.reduce((sum, r, i) => sum + (r.rowCount === 1 ? sizes[i]! : 0), 0);
      const { rows } = await q(`SELECT seats_booked FROM trips WHERE id = $1`, [trip]);
      expect(rows[0].seats_booked).toBe(reserved);
      expect(reserved).toBeLessThanOrEqual(4);
    });

    it('allows only one live booking per passenger per trip', async () => {
      const trip = await newTrip();
      const insert = (status: string) =>
        q(
          `INSERT INTO bookings (id, trip_id, passenger_id, status, pickup_label, pickup_lat, pickup_lng,
             dropoff_label, dropoff_lat, dropoff_lng, updated_at)
           VALUES ($1, $2, $3, $4, 'Aluva', 10.1, 76.35, 'Infopark', 10.01, 76.36, now())`,
          [randomUUID(), trip, passengers[0], status],
        );
      await insert('CANCELLED');
      await insert('REQUESTED');
      await expect(insert('REQUESTED')).rejects.toThrow(/bookings_one_active_per_passenger_trip/);
    });
  });

  it('enforces bike seat capacity of one', async () => {
    await expect(
      q(
        `INSERT INTO vehicles (id, owner_id, type, make, model, colour, registration_number, seat_capacity, updated_at)
         VALUES ($1, $2, 'BIKE', 'Honda', 'Activa', 'Grey', 'KL07ZZ9999', 2, now())`,
        [randomUUID(), ids.driver],
      ),
    ).rejects.toThrow(/vehicles_seat_capacity/);
  });

  it('enforces one-off vs recurring ride shape', async () => {
    await expect(
      q(
        `INSERT INTO ride_offers (id, driver_id, vehicle_id, city_id, origin_label, origin_lat, origin_lng,
           destination_label, destination_lat, destination_lng, route_polyline, route_distance_meters,
           route_duration_seconds, is_recurring, seats_offered, updated_at)
         VALUES ($1,$2,$3,$4,'A',10.1,76.35,'B',10.01,76.36,$5,1000,600, true, 2, now())`,
        [randomUUID(), ids.driver, ids.vehicle, ids.city, ROUTE],
      ),
    ).rejects.toThrow(/ride_offers_schedule_shape/);
  });

  it('keeps payments off while bookings are disabled', async () => {
    await expect(
      q(
        `INSERT INTO city_policies (city_id, booking_mode, payments_enabled, matching_weights, updated_at)
         VALUES ($1, 'DISABLED', true, '{}', now())`,
        [ids.city],
      ),
    ).rejects.toThrow(/city_policies_payments_need_bookings/);
  });

  it('makes booking events append-only', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const trip = await newTripWith(client);
      const booking = randomUUID();
      await client.query(
        `INSERT INTO bookings (id, trip_id, passenger_id, status, pickup_label, pickup_lat, pickup_lng,
           dropoff_label, dropoff_lat, dropoff_lng, updated_at)
         VALUES ($1, $2, $3, 'REQUESTED', 'A', 10.1, 76.35, 'B', 10.01, 76.36, now())`,
        [booking, trip, passengers[1]],
      );
      const event = randomUUID();
      await client.query(
        `INSERT INTO booking_events (id, booking_id, to_status, actor_type) VALUES ($1, $2, 'REQUESTED', 'PASSENGER')`,
        [event, booking],
      );
      await client.query('SAVEPOINT s');
      await expect(
        client.query(`UPDATE booking_events SET reason = 'x' WHERE id = $1`, [event]),
      ).rejects.toThrow(/append-only/);
      await client.query('ROLLBACK TO SAVEPOINT s');
      await expect(
        client.query(`DELETE FROM booking_events WHERE id = $1`, [event]),
      ).rejects.toThrow(/append-only/);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }

    async function newTripWith(c: pg.PoolClient) {
      const id = randomUUID();
      await c.query(
        `INSERT INTO trips (id, ride_offer_id, driver_id, vehicle_id, city_id, departure_at, departure_window_minutes,
           origin_label, origin_lat, origin_lng, destination_label, destination_lat, destination_lng, route_polyline,
           route_distance_meters, route_duration_seconds, pickup_radius_meters, max_detour_minutes, seats_total, updated_at)
         VALUES ($1,$2,$3,$4,$5, now() + interval '2 day', 10, 'A', 10.1, 76.35, 'B', 10.01, 76.36, $6, 1000, 600, 800, 10, 2, now())`,
        [id, ids.offer, ids.driver, ids.vehicle, ids.city, ROUTE],
      );
      return id;
    }
  });
});
