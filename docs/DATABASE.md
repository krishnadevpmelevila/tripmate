# TripMate — Database Architecture

PostgreSQL 16+ with PostGIS 3, accessed through Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`).

| File | Purpose |
|---|---|
| [`services/api/prisma/schema.prisma`](../services/api/prisma/schema.prisma) | Schema |
| [`prisma/migrations/20261120000000_init/migration.sql`](../services/api/prisma/migrations/20261120000000_init/migration.sql) | Initial migration |
| [`test/db/constraints.db-spec.ts`](../services/api/test/db/constraints.db-spec.ts) | Invariant tests |

## 1. Conventions

- **Naming:** snake_case tables and columns (`@@map` / `@map`), so raw spatial SQL stays readable.
- **Primary keys:** UUIDv7 (`@default(uuid(7))`), which are time-ordered and index-friendly. The exceptions are `trip_locations` and `audit_logs`, which use `BIGSERIAL` because they are high-volume and append-only.
- **Timestamps:** `timestamptz(3)` throughout. Local wall-clock times (recurring departures, commute times) are `time` columns, interpreted in the city's timezone.
- **Money:** `numeric(8,2)` with an explicit `currency` (ISO 4217). Never floats.
- **Soft deletion:** only where history matters (users, vehicles). Hard deletes elsewhere cascade intentionally.

## 2. Spatial design

Prisma cannot read or write PostGIS types. Each spatial value is therefore stored twice:

1. **Plain columns Prisma owns:** `lat`/`lng` doubles, an encoded polyline, or GeoJSON.
2. **A `STORED` generated `geography` column** computed from those columns, declared `Unsupported(...)` in the schema and carrying a GIST index.

```sql
"origin" geography(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("origin_lng","origin_lat"),4326)::geography) STORED
"route_geom" geography(LineString, 4326) GENERATED ALWAYS AS (ST_LineFromEncodedPolyline("route_polyline", 5)::geography) STORED
"boundary" geography(MultiPolygon, 4326) GENERATED ALWAYS AS (ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON("boundary_geojson"),4326))::geography) STORED
```

Why:

- Application code never builds geometry by hand.
- The two representations cannot drift apart.
- Prisma's normal create/update APIs work.
- Spatial queries (`ST_DWithin`, `ST_LineLocatePoint`, `ST_Covers`) run on indexed `geography`, in metres.

`geography` (not `geometry`) is used because distances must be true metres at Kochi's latitude without a projection.

**Spatial columns (all GIST-indexed):**

| Table | Columns |
|---|---|
| `saved_locations` | `point` |
| `cities` | `boundary` |
| `service_areas` | `area` |
| `ride_offers` | `origin`, `destination`, `route_geom` |
| `trips` | `origin`, `destination`, `route_geom` |
| `trip_stops` | `point` |
| `ride_requests` | `origin`, `destination` |
| `commute_plans` | `origin`, `destination` |
| `commute_groups` | `origin`, `destination` |

`trip_locations.point` is deliberately not indexed: the table is write-heavy and queried by `(trip_id, recorded_at)`.

## 3. Entity overview

```
City ─┬─ CityPolicy (1:1, regulatory switches)        AdminUser ─┬─ AdminCityScope ─ City
      ├─ ServiceArea (n)                                          ├─ AdminSession
      └─ DocumentRequirement (n)                                  └─ AuditLog (n, append-only)

User ─┬─ Profile (1:1)            ─ Session (n) ─ DeviceToken (n)
      ├─ SavedLocation (n)        ─ EmergencyContact (n)      ─ UserBlock (n:n self)
      ├─ Vehicle (n) ─ Document (n)                           ─ DriverVerification (1:1)
      ├─ RideOffer (n) ─ Trip (n, dated occurrences) ─┬─ TripStop (n)
      │                                               ├─ TripEvent (n) / TripLocation (n) / TripShare (n)
      │                                               └─ Booking (n) ─┬─ BookingEvent (n, append-only)
      ├─ RideRequest (n) ─ RideMatch (n) ─ Trip                       ├─ Rating (≤2)
      ├─ CommutePlan (n) ─┬─ CommuteRecommendation (n)                └─ replacesBooking (BackupMatch lineage)
      │                   └─ JourneyPlan (n, ReturnRide) ─ JourneyPlanLeg (OUTBOUND | RETURN) ─ Booking
      ├─ CommuteGroup (owner) ─ GroupMembership (n) / GroupScheduleSlot (n) / Conversation
      ├─ BackupMatchCase (n) ─ BackupMatchCandidate (n) ─ Trip
      ├─ Conversation ← ConversationParticipant → Message
      ├─ Notification ─ NotificationDelivery (per channel)    ─ NotificationPreference
      ├─ SafetyReport / SosEvent
      └─ Subscription / Transaction (disabled by policy)
```

## 4. Key decisions

### Ride offers vs trips

- A `RideOffer` is what a driver publishes: either one-off (`departure_at`) or recurring (`recurrence_days` plus local `departure_time_local`, with a start and end date). A CHECK constraint (`ride_offers_schedule_shape`) enforces exactly one of these shapes.
- A `Trip` is one dated journey. A job materialises the recurring offers into trips 14 days ahead, and bookings attach to trips.
- Trips **copy** the route and settings. Editing an offer therefore never rewrites the history of past trips, and a single day can be adjusted on its own.

### Seat allocation — never overbook

| Layer | Mechanism |
|---|---|
| Constraint | `CHECK (seats_booked <= seats_total)` and `CHECK (seats_booked >= 0)` on `trips` |
| Atomic reservation | `UPDATE trips SET seats_booked = seats_booked + $n WHERE id=$1 AND status='SCHEDULED' AND seats_booked + $n <= seats_total`. Zero rows updated means the seat is not available |
| One live booking per passenger per trip | Partial unique index on `bookings(trip_id, passenger_id)` where the status is neither `CANCELLED` nor `EXPIRED` |
| State machine | `@tripmate/shared` `seatEffect()` decides exactly when a transition reserves or releases seats |

These are proven under concurrency by `test/db/constraints.db-spec.ts`: 10 parallel reservations against 3 seats yield exactly 3.

### ReturnRide status is derived, not stored

`JourneyPlan` has two `JourneyPlanLeg` rows (unique per direction), each with its own booking. The overall status is computed from the two booking statuses, so it can never claim "both confirmed" when one leg isn't.

### BackupMatch audit trail

`BackupMatchCase` (one per affected booking) records:

- the ranked `BackupMatchCandidate`s;
- the accepted candidate;
- the new booking. Its `replaces_booking_id` links back to the original booking.

Combined with the append-only `booking_events`, this gives a complete trail of the cancellation and replacement.

### Account deletion

1. **Request.** `DELETE /v1/me` sets `DELETION_PENDING` and revokes every session.
2. **Grace period.** After 30 days the worker anonymises the account:
   - deletes saved places, emergency contacts, device tokens, sessions, blocks and notification preferences;
   - replaces the profile name with "Deleted user" and clears its personal fields;
   - releases the phone and email;
   - sets `DELETED`.
3. **What is kept.** Trips, bookings, ratings and safety records stay, attributed to the anonymised row.
4. **Cancelling.** Signing in during the grace period cancels the deletion.

### Privacy

- `saved_locations` keeps the exact coordinates, which only the owner can read. Other users only ever see `locality`.
- The street address is stored as app-level AES-GCM ciphertext.
- `trip_locations` holds samples only during active trips, and is purged after `city_policies.location_retention_days` (default 30).
- Documents store a storage key, a SHA-256 hash (to detect reuse) and the last four digits only. Full ID numbers are never stored.

### Append-only evidence

A trigger (`tripmate_prevent_mutation`) blocks `UPDATE` and `DELETE` on `audit_logs` and `booking_events`. In production the application role should additionally be granted only `INSERT, SELECT` on those tables.

### Regulatory defaults

`city_policies` defaults every regulated capability to off:

- `booking_mode = 'DISABLED'`
- `cost_sharing_enabled`, `payments_enabled`, `commission_enabled` and `bike_pooling_enabled` all `false`

A CHECK constraint forbids enabling payments or commission while bookings are disabled.

## 5. Other constraints (abridged)

| Area | Constraint |
|---|---|
| `users.phone` | E.164 regex; anonymised (`DELETED`) users hold `deleted:<id>` instead, which frees the number (migration `20261121000000_deleted_user_phone`) |
| `users.email` | lower-case |
| `profiles` | rating 0–5, reliability 0–100 |
| `vehicles` | seat capacity 1–7, and bikes exactly 1 |
| `vehicles` | registration format |
| `vehicles` | unique registration among non-deleted vehicles (partial unique index) |
| `documents` | ≤ 10 MB, MIME allow-list (JPEG, PNG, WebP, PDF) |
| `ratings` | 1–5 stars; nobody can rate themselves |
| `user_blocks` | nobody can block themselves |
| Scores | 0–100 on matches, recommendations and BackupMatch candidates |
| `ride_requests` | window `latest >= earliest` |
| Commute plans and groups | at least one day |

## 6. Seeds

| Seed | Command | Contents | Production-safe |
|---|---|---|---|
| Reference | `npm run db:seed` | Kochi city, policy (everything disabled), service areas, document requirements. Idempotent. Also exported as `seedReference()` and applied by the integration tests | ✅ |
| Development | `npm run db:seed:dev` | Four `DEV`-prefixed users (+91 90000 00001–4), approved drivers with vehicles and approved document records (no files behind them; storage keys start `dev-seed/`); switches Kochi to `PILOT` | ❌ Refuses `NODE_ENV=production` and non-local databases |

## 7. Operating notes

- **Apply migrations:** `npm run db:migrate` (`prisma migrate deploy`). New migrations are created with `npm run db:migrate:dev`.
- **Generated geography columns:** the schema declares them as `Unsupported(...) @default(dbgenerated("…"))` with expressions exactly as PostgreSQL normalises them, and the GIST indexes as `@@index([...], type: Gist)`. As a result, `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` is empty.
  - When adding a spatial column, write it as `GENERATED ALWAYS AS (…) STORED` in the migration SQL.
  - Then copy Prisma's introspected expression (`prisma db pull --print`) into the schema.
- **Indexes for hot paths:**
  - matching: `trips_bookable_idx` partial index plus the GIST on `route_geom`;
  - inbox: `notifications(user_id, created_at desc)`;
  - chat: `messages(conversation_id, created_at)`;
  - admin queues: `documents(status, uploaded_at)` and `safety_reports(status, severity, created_at)`.
- **Partitioning candidates at scale:** `trip_locations` and `audit_logs` (by month).
