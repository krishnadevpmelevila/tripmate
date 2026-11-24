# TripMate — Architecture

## 1. System overview

```
             ┌────────────────────┐   ┌─────────────────────┐   ┌──────────────────┐
             │  Mobile app        │   │  Admin dashboard    │   │  Public website  │
             │  Expo / RN / TS    │   │  Next.js (App Rtr)  │   │  Next.js (SSG)   │
             └─────────┬──────────┘   └──────────┬──────────┘   └────────┬─────────┘
          REST + Socket.IO (JWT)          REST (admin JWT + MFA)    static + contact form
                       │                         │                       │
             ┌─────────▼─────────────────────────▼───────────────────────▼─────────┐
             │                    TripMate API — NestJS modular monolith           │
             │  auth · users · vehicles · verification · cities · geo/routing      │
             │  rides · search · matching · bookings · trips · commute · groups    │
             │  returnride · backupmatch · chat · notifications · ratings · safety │
             │  cost-sharing · payments(off) · subscriptions(off) · admin · audit  │
             └───────┬──────────────┬──────────────┬───────────────┬──────────────┘
                     │              │              │               │
              ┌──────▼─────┐  ┌─────▼─────┐  ┌─────▼──────┐  ┌─────▼──────────────┐
              │ PostgreSQL │  │  Redis    │  │ S3-compat. │  │ External providers │
              │ + PostGIS  │  │ cache,    │  │ object     │  │ Google Maps, FCM,  │
              │ (Prisma)   │  │ BullMQ,   │  │ storage    │  │ SMTP/SES, SMS,     │
              └────────────┘  │ Socket.IO │  └────────────┘  │ Sentry             │
                              │ adapter   │                  └────────────────────┘
                              └─────┬─────┘
                              ┌─────▼──────────────────────────┐
                              │ Worker process (same codebase) │
                              │ BullMQ processors: notify,     │
                              │ match, backupmatch, expiry,    │
                              │ occurrence generation, purge   │
                              └────────────────────────────────┘
```

### Why a modular monolith

At launch, one city's traffic fits comfortably in one Postgres instance and a few API replicas. A modular monolith gives:

- Transactional consistency for booking and seat allocation. This is the most important invariant, and it is trivial in one database and hard across services.
- One deploy unit and one set of migrations.
- Module boundaries enforced by NestJS modules. Cross-module calls go through exported services, never through another module's repository or tables. A module can later be extracted (matching and notifications are the likely first candidates) without rewriting callers.

The same image runs in two roles:

- `api`: HTTP + WebSocket.
- `worker`: BullMQ processors and scheduled jobs.

The role is selected by entrypoint (`dist/main.js` vs `dist/worker.js`).

## 2. Repository structure

```
tripmate/
├── apps/
│   ├── mobile/          Expo app (Android, iOS). Expo Router, TanStack Query, Zustand
│   ├── admin/           Next.js admin dashboard
│   └── website/         Next.js public website
├── services/
│   └── api/             NestJS API + worker. Prisma schema & migrations live here
├── packages/
│   ├── types/           Shared TS types & enums (booking states, roles, DTO shapes)
│   ├── validation/      Zod schemas shared by API (Standard Schema pipe) and clients
│   ├── shared/          Pure domain logic: booking state machine, scoring, cost-share
│   └── ui/              Design tokens (TS + CSS variables) for every surface
├── infrastructure/
│   ├── docker/          Dockerfiles, local service config
│   └── deployment/      AWS-compatible deployment templates
├── docs/                PRD, architecture, database, API, security, design, plans
├── docker-compose.yml   Local Postgres+PostGIS, Redis, MinIO, Mailpit
└── README.md
```

Packages are built to ESM (`dist/`) with `tsc` and consumed through npm workspaces. The API is ESM (NestJS 12), and Expo and Next consume the same ESM output. The rule for package dependencies is that they only point downwards:

`types ← validation ← shared`. `ui` is independent.

## 3. API internals

### 3.1 Cross-cutting

| Concern | Implementation |
|---|---|
| Config | `@nestjs/config` + Zod schema; the app refuses to boot on invalid env, and production rejects dev-only providers |
| Validation | Zod schemas from `@tripmate/validation` via Nest's `StandardSchemaValidationPipe` |
| Logging | `nestjs-pino` JSON logs, request IDs, redaction of `authorization`, `cookie`, `otp`, `password`, `token`, document fields |
| Errors | Global exception filter producing `{ error: { code, message, requestId } }`; no stack traces in responses |
| Security headers | `helmet`; CORS allow-list from config |
| Rate limiting | `@nestjs/throttler` with Redis storage; stricter buckets on `/auth/*` |
| AuthN | Short-lived JWT access token (15 min) + opaque rotating refresh token (hashed in DB) |
| AuthZ | Role guard (user/admin roles) + per-resource policy checks in services (object-level authorization) |
| Regulatory | `RegulatoryPolicyService` reads per-city policy; guards on booking, cost-share and payment endpoints |
| Audit | `AuditService.record()` invoked inside the same transaction as sensitive mutations |
| API docs | OpenAPI at `/api/docs` (non-production) |
| Health | `/api/health/live`, `/api/health/ready` (DB + Redis) |
| Errors/APM | Sentry when `SENTRY_DSN` is set |

### 3.2 Modules and ownership

| Module | Owns tables | Notes |
|---|---|---|
| `auth` | sessions, otp state (Redis) | OTP send/verify, refresh rotation, device sessions |
| `users` | users, profiles, saved_locations, emergency_contacts, user_blocks | Profile, role preference, privacy |
| `vehicles` | vehicles | Car/bike, seats |
| `verification` | documents, driver_verifications, document_requirements | Upload via signed URL, review workflow, expiry |
| `cities` | cities, service_areas, city_policies | Multi-city & regulatory configuration |
| `geo` | route_cache (Redis) | `RoutingProvider` interface: Google implementation; dev-only approximation provider |
| `rides` | ride_offers, trips (occurrences), trip_stops | One-off & recurring offers; occurrence generation job |
| `matching` | ride_requests, ride_matches | Candidate filter (PostGIS) → scoring → routing refinement |
| `bookings` | bookings, booking_events | State machine, seat allocation with row locks |
| `trips` | trip_events, trip_locations, trip_shares | Lifecycle, live location, share links |
| `commute` | commute_plans, commute_recommendations | Daily Commute + ReturnRide plans |
| `groups` | commute_groups, group_memberships, group_schedule_slots | Commute groups |
| `backupmatch` | backup_cases, backup_candidates | Driver-cancellation recovery |
| `chat` | conversations, conversation_participants, messages | REST history + Socket.IO realtime |
| `notifications` | notifications, notification_deliveries, notification_preferences, device_tokens | FCM/email/SMS/in-app via BullMQ |
| `ratings` | ratings | Two-way ratings, reliability score jobs |
| `safety` | safety_reports, sos_events | Reports, incidents, SOS, moderation queue |
| `costsharing` | (fields on bookings/trips) | Policy-capped contribution calculator |
| `payments` | transactions | Disabled by flag; provider interface only |
| `subscriptions` | subscriptions | Disabled by flag |
| `admin` | admin_users, admin_sessions | Admin auth (password + TOTP), RBAC, city scope |
| `audit` | audit_logs | Append-only audit trail |

### 3.3 Booking and seat allocation (core invariant)

A driver must never have more passengers than seats. This is enforced in three layers:

1. **Database constraint:** `trips.seats_booked <= trips.seats_total` and `seats_booked >= 0` (CHECK constraints).
2. **Atomic conditional update** inside the booking transaction:
   `UPDATE trips SET seats_booked = seats_booked + $n WHERE id = $id AND seats_booked + $n <= seats_total AND status = 'SCHEDULED'`.
   If zero rows are updated, the seat is unavailable and the booking is rejected.
3. **State machine:** seats are reserved on `REQUESTED → ACCEPTED` and released exactly once on transitions out of the seat-holding states (`ACCEPTED`, `CONFIRMED`, `DRIVER_ARRIVED`, `IN_PROGRESS`) into `CANCELLED`/`EXPIRED`. Every transition writes a `booking_events` row in the same transaction. Transition rules live in `@tripmate/shared` and are unit-tested.

Concurrent accept attempts are covered by integration tests: N parallel accepts against a trip with fewer than N free seats.

### 3.4 Matching pipeline

```
search(origin, destination, window, vehicle)
  │
  ├─1. City resolution: origin & destination must be inside an active service area
  ├─2. Candidate filter (PostGIS, single SQL):
  │      trips in time window ± flexibility, status SCHEDULED, seats free, vehicle allowed
  │      AND ST_DWithin(route_geom, origin, driver.pickupRadius + passenger walk)
  │      AND ST_DWithin(route_geom, destination, …)
  │      AND ST_LineLocatePoint(route, origin) < ST_LineLocatePoint(route, destination)
  │      → at most N (default 50) candidates, GIST index on route_geom
  ├─3. Geometric scoring: overlap ratio, pickup/drop distance, time delta, reliability
  ├─4. Routing refinement for top K (default 10): detour via RoutingProvider
  │      (driver origin → pickup → drop → driver destination), cached in Redis by
  │      geohash-rounded coordinates + time bucket
  ├─5. Final score (weights from city policy), normalised 0–100, reasons generated
  └─6. Hard filters: blocks, gender preference, verification, regulatory policy
```

ReturnRide runs the pipeline twice (each direction independently). BackupMatch runs it with the cancelled trip's pickup and drop points, and excludes the cancelling driver.

### 3.5 Realtime

There is one Socket.IO namespace, `/rt`, authenticated with the access token. Rooms:

- `user:{id}`: notifications.
- `trip:{id}`: live location and status, for participants only.
- `conversation:{id}`: chat.

The Redis adapter lets the gateway scale horizontally. Location updates are rate-limited to one every 5 seconds per device, and are accepted only from the trip's driver while the trip is `IN_PROGRESS` or `DRIVER_ARRIVED`.

### 3.6 Background jobs (BullMQ)

| Queue | Jobs |
|---|---|
| `notifications` | fan-out → per-channel delivery with retry/backoff, dead-letter |
| `matching` | commute recommendation refresh, standing-request rematch |
| `backupmatch` | build cases on driver cancellation |
| `rides` | generate recurring trip occurrences (rolling 14 days) |
| `lifecycle` | expire stale requests, auto-complete abandoned trips → `DISPUTED` review |
| `verification` | document expiry reminders, mark `EXPIRED` |
| `privacy` | purge trip locations past retention, account deletion anonymisation |

### 3.7 Mobile app

**Platform plan:**

- **Android** is the launch platform: React Native/Expo compiled to a native app, distributed through Google Play.
- **iOS** follows later from the same codebase.
- **The Expo web build** exists only as a development preview (with an SVG stand-in for the map); it is not a product.


```
apps/mobile/src/
├── app/                 Expo Router routes only (screens + layouts)
├── components/ui/       Design-system primitives (Button, TextField, Card, Sheet …)
├── components/…         Feature components
├── features/<domain>/   API hooks (TanStack Query), feature logic
├── lib/api/             Typed fetch client, token refresh, error mapping
├── lib/store/           Zustand stores (session, preferences)
└── theme/               Theme built from @tripmate/ui tokens
```

- Server state lives in TanStack Query; client/session state in Zustand. Tokens are stored in `expo-secure-store`, never in AsyncStorage.
- Maps: `react-native-maps` (Google provider on Android, Apple/Google on iOS). This requires a development build. Expo Go isn't supported for map screens.
- Location: `expo-location`. Foreground permission for search; background permission is requested only for drivers during an active trip, with a clear rationale.

### 3.8 Admin and website

- **Admin:** Next.js App Router, server components fetching the admin API with the admin session in an httpOnly cookie. All mutations go through server actions or route handlers, with CSRF protection by SameSite=strict plus an origin check.
- **Website:** Next.js, static by default, with a contact form posting to the API.

## 4. Multi-city

Nothing city-specific is hardcoded. A `City` row carries:

- Its boundary (MultiPolygon), timezone, currency, locales, and supported vehicle types.
- Its `CityPolicy`: booking mode, cost-sharing caps, matching weights, required documents, and operating restrictions.

`ServiceArea` rows (polygons) restrict where rides can start and end. A new city is onboarded by inserting configuration through the admin dashboard or the reference seed. Kochi is the first configured city.

## 5. Environments

| Env | Data | Providers |
|---|---|---|
| `development` | Dev seed (fake users, clearly prefixed `DEV-`) | Dev routing approximation allowed; SMS goes to a no-op provider and sign-in uses configured test phone numbers with a fixed test OTP (`DEV_TEST_PHONES`, `DEV_TEST_OTP`) — OTPs are never logged, and both settings are rejected in production |
| `staging` | Synthetic data | Real providers in test mode |
| `production` | Reference seed only (cities, policies, document requirements) | Real providers; config validation forbids dev providers |

Seeds live in `services/api/prisma/seed/`:

- `reference/`: production-safe configuration.
- `dev/`: fake development data that refuses to run when `NODE_ENV=production`.
