# TripMate — Technical Implementation Plan & Milestones

## 1. Technology decisions

Versions current as of November 2026.

| Area | Choice | Notes |
|---|---|---|
| Language | TypeScript 6 | TS 7 (native compiler) is released but ecosystem tooling (Expo, Next, Nest CLI) still targets 6.x |
| Package manager | npm workspaces | No extra tooling required; Turborepo can be added later for caching |
| Mobile | Expo SDK 58, React Native 0.88, Expo Router, TanStack Query 5, Zustand 5 | Development builds (not Expo Go) once maps land |
| API | NestJS 12 (ESM), Zod 4 via Standard Schema validation pipe | Vitest for tests |
| DB | PostgreSQL 16+ with PostGIS 3, Prisma 7.10 (`prisma-client` generator + `@prisma/adapter-pg`) | Prisma 8 is still RC; geometry columns via `Unsupported(...)` + raw SQL |
| Jobs | Redis 7+, BullMQ (`@nestjs/bullmq`) | Separate worker entrypoint |
| Realtime | Socket.IO with Redis adapter | |
| Admin / website | Next.js 16 (App Router), Tailwind CSS 4 with TripMate tokens | |
| Maps | Google Maps Platform (Routes API, Places, Geocoding) behind a `RoutingProvider` interface | Mapbox can be added as an alternative implementation |
| Storage | S3-compatible (AWS S3 / MinIO locally) with presigned URLs | |
| Push | Firebase Cloud Messaging (via `expo-notifications` device tokens + `firebase-admin`) | |
| Observability | `nestjs-pino`, Sentry | |

## 2. Phases and milestones

Each phase ends with: a report of implemented functionality, a file list, test results, documentation updates, a list of known gaps, and the plan for the next phase.

### Phase 1 — Design & foundation ✅

| # | Deliverable | Done when |
|---|---|---|
| 1.1 | Planning docs (PRD, architecture, screen inventory, DB, API, security, plan) | In `docs/` |
| 1.2 | Monorepo with npm workspaces, shared TS config, lint/format | `npm install` + `npm run build` succeed |
| 1.3 | Design system: tokens (`@tripmate/ui`), DESIGN_SYSTEM.md, high-fidelity key-screen designs | Tokens consumed by mobile, admin and website |
| 1.4 | Shared packages: `types`, `validation`, `shared` (booking state machine) | Unit tests pass |
| 1.5 | Complete Prisma schema for all domain entities + initial SQL migration incl. PostGIS geometry columns, GIST indexes, CHECK constraints | `prisma validate` passes; migration applies on PostGIS |
| 1.6 | API scaffold: config validation, logging w/ redaction, error filter, helmet, rate limiting, OpenAPI, health checks, cities read endpoint | Unit + e2e tests pass |
| 1.7 | Reference seed (Kochi city, service areas, policy, document requirements) and separate dev seed | Seeds run; dev seed refuses production |
| 1.8 | Mobile scaffold: Expo Router, providers, theme, design-system primitives, dev gallery, API client | Typecheck passes; web preview renders |
| 1.9 | Admin scaffold + website scaffold on shared tokens | `next build` passes |
| 1.10 | docker-compose for Postgres/PostGIS, Redis, MinIO, Mailpit; Dockerfile for API | Compose file valid |

### Phase 2 — User management ✅

| # | Deliverable |
|---|---|
| 2.1 | Phone OTP auth: HMAC-hashed OTP in Redis, TTL, attempt limits, per-phone/IP/device rate limits, SMS provider interface |
| 2.2 | JWT access tokens (asymmetric keys, `kid` rotation) + refresh token rotation with reuse detection; device sessions; logout; logout-all |
| 2.3 | Profiles, saved locations (privacy-preserving), emergency contacts, role preference, language |
| 2.4 | Email add/verify; account recovery; account deletion with grace period + anonymisation job |
| 2.5 | Vehicles CRUD; document upload via presigned S3 URLs with type/size limits and magic-byte verification; verification workflow & expiry jobs |
| 2.6 | Mobile: onboarding flow (M-A1…A7), profile, vehicles, verification centre, settings/sessions |
| 2.7 | Tests: auth flows, rate limits, token reuse detection, object-level authz on vehicles/documents |

### Phase 3 — Core mobility ✅

| # | Deliverable |
|---|---|
| 3.1 | Geo module: Google Routes/Places/Geocoding provider, Redis cache, dev approximation provider (blocked in prod) |
| 3.2 | Ride offers (one-off + recurring) and occurrence generation job; trip stops |
| 3.3 | Matching engine (candidate SQL, scoring, routing refinement, reasons); search endpoint |
| 3.4 | Cost-sharing calculator (policy-capped) |
| 3.5 | Bookings: state machine, seat allocation with conditional update, events, expiry jobs; concurrency tests |
| 3.6 | Trip lifecycle: arrived/start/drop/complete/cancel; live location via Socket.IO; chat |
| 3.7 | Ratings + reliability score |
| 3.8 | Mobile: map-first home, search, results, ride detail, request, booking detail, offer wizard, driver requests, active trip, live trip, rating, chat |

### Phase 4 — Differentiators

| # | Deliverable |
|---|---|
| 4.1 | Daily Commute plans + recommendation job + weekly board |
| 4.2 | ReturnRide plans (two independent legs, derived status, alternatives, standing requests) |
| 4.3 | Commute groups (memberships, invites, requests, schedule slots, group chat, history) |
| 4.4 | BackupMatch (cases, candidates, ranking, explicit acceptance, audit trail) |
| 4.5 | Mobile screens M-T2, M-S6/S7, M-C1…C6, M-B1 |

### Phase 5 — Trust & admin

| # | Deliverable |
|---|---|
| 5.1 | Safety: reports, blocks, incidents, SOS workflow, trip share links, suspicious-activity rules |
| 5.2 | Notifications: preferences, FCM, email, SMS, in-app inbox, delivery tracking |
| 5.3 | Admin auth (password + TOTP), RBAC with city scope, audit log |
| 5.4 | Admin modules A-1…A-20 |
| 5.5 | Website content pages, contact form |

### Phase 6 — Quality & release

| # | Deliverable |
|---|---|
| 6.1 | E2E: Maestro flows for mobile; Playwright for admin |
| 6.2 | Load tests (k6): concurrent search, matching, booking contention, location fan-out, notification throughput |
| 6.3 | Security testing: ASVS L2 checklist, MASVS checks, dependency scanning (npm audit / OSV in CI), ZAP baseline on staging |
| 6.4 | Performance: query plans for matching SQL, cache hit rates, bundle size |
| 6.5 | CI/CD (GitHub Actions), EAS build profiles, infrastructure templates, runbooks |

## 3. Phase reports

Phase reports are appended below as each phase completes.

### Phase 1 report — 2026-11-20

**Implemented**

- **Docs:**
  - [PRD](PRD.md), [architecture](ARCHITECTURE.md) (including the repository structure) and [screen inventory](SCREEN_INVENTORY.md).
  - [Database](DATABASE.md), [API](API_DOCUMENTATION.md), [security](SECURITY.md) (threat model T1–T8) and [design system](DESIGN_SYSTEM.md).
  - [Deployment](DEPLOYMENT.md) and [environment variables](ENVIRONMENT_VARIABLES.md).
  - High-fidelity [screen designs](design/screens.html) for 9 key screens.
- **Monorepo:** npm workspaces, shared `tsconfig.base.json` and Prettier. npm 11 is pinned (`packageManager`) with an install-script allow-list. React is pinned to a single version (`overrides`).
- **`@tripmate/ui`:**
  - Brand tokens in light and dark schemes, typography, spacing, radius, elevation and motion.
  - Generated CSS variables.
  - Status presentation shared by mobile and admin.
  - WCAG AA contrast unit tests.
- **`@tripmate/types`, `@tripmate/validation`, `@tripmate/shared`:**
  - Domain enums.
  - Zod primitives (E.164/Indian phone normalisation, coordinates, times, days).
  - The **booking state machine**, with actor permissions and seat accounting, tested along every legal path.
- **Database:**
  - A complete Prisma schema: 45 models covering every entity in the brief.
  - An initial migration with 17 PostGIS generated geography columns and 16 GIST indexes.
  - Overbooking CHECKs and the partial unique index for live bookings.
  - Domain CHECKs, append-only triggers, and regulatory defaults all OFF.
  - A reference seed (Kochi) and a guarded dev seed.
- **API (NestJS 12):**
  - Validated config with production guards.
  - pino logging with redaction and query stripping.
  - A uniform error envelope, with DB outages mapped to 503.
  - helmet, CORS allow-list, throttling, 100 KB body limit, and URI versioning.
  - OpenAPI at `/api/docs`.
  - Sentry with PII collection disabled.
  - Health checks: `live` and `ready` (Postgres/PostGIS + Redis).
  - `GET /v1/cities` and `GET /v1/cities/:slug`.
- **Mobile (Expo 58):**
  - Expo Router, TanStack Query, Zustand (appearance), Inter, and a light/dark theme from tokens.
  - 17 design-system primitives.
  - A typed API client.
  - A Phase 1 entry screen showing live API and city status.
  - A dev-only design-system gallery and a not-found screen.
  - `expo-doctor` passes 20/20.
- **Admin (Next.js 16):**
  - Tailwind 4 mapped to the TripMate tokens, and security headers (noindex, frame-deny).
  - A live `/status` page (dependencies + cities) that reads only public endpoints.
  - No links to modules that don't exist yet.
- **Website (Next.js 16):** a static, responsive landing page (features, how it works, safety, FAQ). No store links until listings exist.
- **Infrastructure:** `docker-compose.yml` (PostGIS 17-3.5, Redis 7.4, optional API), a multi-stage API Dockerfile with a migrate target, and `.claude/launch.json` dev servers.

**Test results**

| Suite | Result |
|---|---|
| `@tripmate/validation` | 15 passed |
| `@tripmate/shared` | 9 passed |
| `@tripmate/ui` | 4 passed |
| API unit | 35 passed |
| API e2e (HTTP pipeline with faked stores) | 13 passed |
| API DB invariants (`test:db`) | 11 passed on PostgreSQL 18.6 + PostGIS 3.7.0 (verified after the initial report, same day) |
| Typecheck, lint | pass (all workspaces) |
| Production builds | API (`nest build`), admin and website (`next build`), mobile web export |
| Manual | Built API booted against local Redis; screens reviewed in light and dark at phone width |

**Not verified / incomplete**

1. ~~Migration and seeds never applied to a real database~~ — **resolved.**
   - The migration applies cleanly. PostGIS accepts every generated-column expression.
   - Seeds run, and the reference seed is idempotent. The dev seed refuses `NODE_ENV=production`.
   - All 11 DB invariant tests pass, including 10 concurrent reservations against 3 seats producing exactly 3.
   - `prisma migrate diff` (database vs schema) is empty, after declaring the generated columns as `@default(dbgenerated(…))` and the GIST indexes as `@@index(…, type: Gist)`.
   - The local cluster runs without Docker (`npm run db:local:init`).
2. ~~Docker artefacts never built~~ — **resolved.**
   - `docker compose config` is valid.
   - The API image builds and serves a ready check and `/v1/cities` against PostGIS and Redis.
   - The `migrate` target applies migrations.
   - The first build exposed a stale-`tsbuildinfo` bug: `tsc -b` skipped emitting when `dist/` was absent. Fixed by keeping the build info in `dist/` and excluding it from the Docker context.
3. Mobile has only been run as a web build; no iOS or Android build yet. Maps are not added until Phase 3.
4. App icons and splash screen are Expo template placeholders; brand assets are needed.
5. The bundle ID `in.tripmate.app` is a placeholder until the store accounts exist.
6. Rate limiting is in-memory per instance. It moves to Redis in Phase 2.
7. Object storage (S3-compatible) is not in compose yet: the MinIO image is no longer published on Docker Hub. An alternative will be chosen in Phase 2.

**Next: Phase 2 plan**

1. Add a CI workflow (typecheck, lint, unit, e2e, and `test:db` against a PostGIS service container).
2. Auth module:
   - OTP request/verify (HMAC-hashed, Redis TTL, attempt and rate limits, SMS provider interface with a dev no-op provider);
   - asymmetric JWT access tokens and rotating refresh tokens with reuse detection;
   - sessions endpoints;
   - Redis-backed throttler with auth buckets.
3. Users module: profile, role preference, language, saved locations (AES-GCM address, owner-only coordinates), emergency contacts, blocks, email verification, account deletion with grace period.
4. Vehicles and verification:
   - CRUD;
   - presigned uploads (S3-compatible local service added to compose);
   - magic-byte validation;
   - verification state and expiry jobs (first BullMQ worker entrypoint).
5. Mobile:
   - onboarding M-A1…A7 with `expo-secure-store` tokens;
   - profile, vehicles, verification centre, sessions, delete account.
6. Tests: auth flows, token reuse, rate limits, and object-level authorisation (IDOR) on vehicles, documents and locations.

### Phase 2 report — 2026-11-24

**Implemented**

- **Auth (API):**
  - Phone OTP: HMAC-hashed, single-use codes; attempt, cooldown and per-number/IP/device limits; fails closed.
  - Ed25519 access tokens with `kid` rotation.
  - Rotating refresh tokens with reuse detection (the device session is revoked and audited).
  - Immediate revocation through a Redis list with a DB fallback.
  - Device sessions with remote sign-out; sign out / sign out everywhere.
  - Step-up re-verification for sensitive changes.
  - Email-based recovery for lost numbers (single-use recovery token; other sessions revoked; email notice).
  - Redis-backed rate limiting.
- **Users (API):**
  - Profile with role, language, city, gender and same-gender preference.
  - Saved places (address AES-256-GCM encrypted, owner-only).
  - Emergency contacts (step-up, max 3).
  - Blocks.
  - Recovery email with verification.
  - Account deletion with a 30-day grace period and an anonymisation job. Migration `20261121000000` frees the phone numbers of deleted accounts.
- **Vehicles & verification (API):**
  - Vehicle CRUD with normalised, unique registrations and city seat caps.
  - Document upload through presigned PUTs bound to the SHA-256 and content type, with server checks of size, checksum and magic bytes.
  - Owner-only download links.
  - Identity, driver and vehicle status derived from city requirements, plus a `nextStep` for the app.
  - Reviewer decision service (used by the Phase 5 admin queue).
  - Daily expiry job.
- **Infrastructure:**
  - Crypto, storage (S3/RustFS), SMS (no-op, Twilio REST) and email (no-op, SMTP) services; audit service.
  - BullMQ worker (`dist/worker.js`) with idempotent daily schedules.
  - Compose adds RustFS, Mailpit and worker; key generator script.
  - GitHub Actions CI workflow.
- **Mobile:**
  - Welcome, phone and code screens with SMS autofill; two-step onboarding (profile + city, then role).
  - Route guards by session state; secure token storage; refresh shared by concurrent requests; session restore on launch.
  - Account home; edit profile; vehicles list, add and detail; verification centre; document upload (camera, photos, PDF; expiry; last 4 digits).
  - Emergency contacts with step-up; settings for devices, blocked members, recovery email, sign-out and delete account.

**Test results (2026-11-21)**

| Suite | Result |
|---|---|
| Unit (packages + API) | 109 passed |
| API e2e | 13 passed |
| DB invariants (PostGIS) | 11 passed |
| API integration, real Postgres + Redis + RustFS | 35 passed |
| Typecheck, lint | pass |
| Builds | API, admin, website, mobile web |

The integration suite covers:

- **OTP:** single use under concurrency, lockout, cooldown, rate limits, no enumeration.
- **Tokens:** rotation, reuse revocation, tampered JWTs, immediate sign-out.
- **Authorisation:** cross-user access returns 404 for sessions, places, contacts, vehicles, uploads and documents.
- **Step-up and recovery:** step-up gates; the full recovery flow.
- **Data at rest:** address encryption.
- **Documents:** real presigned uploads, with tampered and mislabelled files rejected.
- **Verification lifecycle:** rejection → approval → expiry.
- **Deletion:** anonymisation.

**Manual check:** in the web preview, sign-up through onboarding, the account home, adding a vehicle, and step-up + adding an emergency contact all worked against the running API. The worker registered its schedules in Redis. Email codes arrived in Mailpit.

**Not verified / open**

1. **CI has never run**: there is no remote yet. Its dependency-audit step (`--audit-level=high`) **will fail** on two advisories in build tooling (Prisma config / `effect`, Expo / `minimatch`). See SECURITY.md §3. Lowering the gate was blocked by Claude Code's safety checks, so this needs the project owner's decision.
2. **Document upload from the app** has not been run on a device or through the web file picker; the same API sequence is covered by integration tests. On a phone, set `S3_PUBLIC_ENDPOINT` to the computer's LAN IP. The web preview may also need CORS on the storage server.
3. **No malware scanning** of uploads (documents stay `scanStatus=PENDING`). Candidates: GuardDuty Malware Protection for S3, or ClamAV in the worker.
4. **Twilio** is implemented against its documented REST API and unit-tested with a fake transport; not tried with a live account or DLT templates. Production needs a provider decision (Twilio, MSG91…).
5. **Document expiry reminders** (30/7/1 days) need the notifications module (Phase 5); only the expiry itself is automated.
6. **Deferred to Phase 3:** saved-place screens, the "Add Home & Work" onboarding step and the location permission primer, since they need place search and maps. The saved-places API exists.
7. `DATA_ENCRYPTION_KEY` comes from the environment; move it to KMS before launch.
8. **Profile photos:** the field exists, but there's no upload flow yet; `photoUrl` is always null.
9. **The web preview keeps tokens in memory** (a reload signs you out) by design. Native builds were not run.

**Next: Phase 3 plan (core mobility)**

1. Geo module: Google Routes/Places/Geocoding behind `RoutingProvider`; Redis cache; a labelled dev approximation; place search proxy.
2. Ride offers (one-off and recurring), with publishing gated by `canOfferRides` and city booking mode; occurrence generation job.
3. Matching engine: PostGIS candidate SQL → scoring → routing refinement → reasons; search endpoint.
4. Cost-sharing calculator (policy-capped).
5. Bookings: state machine, conditional seat reservation, events, expiry jobs; concurrency tests through the API.
6. Trip lifecycle and live location (Socket.IO), chat, ratings and reliability.
7. Mobile:
   - the map-first tab layout (Home, Commute, Trips, Inbox, Profile);
   - search, results, ride detail, request and booking;
   - the offer wizard, driver requests and active trip;
   - saved places and the location primer.

### Phase 3 report — 2026-11-24

**Platform decision.** The mobile app is a native **Android** app first, with iOS later. The Expo web build is only a development preview. Phase 3 was verified on an Android 15 (API 35) emulator running the native debug build (`expo-dev-client`), not in the browser.

**Implemented**

- **Geo (API):**
  - Google Routes + Places (New) provider behind `RoutingProvider`/`PlacesProvider`, with Redis caching.
  - A labelled dev approximation over a Kochi gazetteer; config refuses it outside development.
  - Place search and details proxy.
  - Reverse lookup `GET /places/reverse`: the nearest landmark, so a GPS point is published as "Near Aluva Metro Station" and never as "Current location".
- **Ride offers (API):**
  - One-off and weekly offers, gated by driver verification and city policy.
  - Occurrence generation job (two weeks ahead).
  - Pause, resume and end; unbooked trips are withdrawn.
- **Matching (API):**
  - PostGIS candidate SQL (`ST_DWithin`, `ST_LineLocatePoint`) → `scoreMatch` (35/25/20/10/10) → reasons.
  - Same-gender and policy filters.
- **Cost sharing:** a policy-capped contribution calculator. Cost sharing is **off by default**; Kochi's rides are free until an admin enables it.
- **Bookings (API):**
  - State machine with optimistic versioning, an atomic conditional seat reserve and an event per transition.
  - Accept, reject, confirm and cancel with reasons.
  - Expiry job: unanswered requests, and accepted bookings that were never confirmed.
- **Trips (API):**
  - Start (up to 30 min early), per-passenger arrived / picked up / dropped off, complete, cancel.
  - Live location (rate-limited, passengers of that trip only, purged by the retention job).
  - A trip the driver never starts drops out of "upcoming" after a 60-minute grace period.
- **Chat:** per-booking conversations; phone numbers and emails redacted server-side; system messages.
- **Ratings and reliability:**
  - One rating per side per booking; reliability score.
  - Other members see an average only after **3 ratings**, so nobody can read back how one co-traveller rated them.
- **Realtime:** a Socket.IO `/rt` namespace with a Redis adapter; account and trip rooms; booking, trip and chat events.
- **Mobile (Android):**
  - Map-first Home (Home / Trips / Account tabs); search; results with match score and reasons; ride detail and request.
  - Booking detail with live driver position; chat; rating.
  - Offer wizard (route, schedule, seats & preferences, review); ride and trip management; driver trip screen with foreground location sharing.
  - Saved places; a location primer before the Android permission prompt.

**Android-specific fixes made during device testing**

1. **Crash on Home without a Maps key:** Google's renderer throws on mount. Keyless builds now draw a tile-free route sketch (`RouteSchematic`), selected via `extra.androidMapsKeyConfigured`.
2. **Edge-to-edge (Android 15):** the tab bar sat under the gesture bar, and the keyboard covered inputs because `adjustResize` no longer applies. Fixed with safe-area insets and keyboard avoidance built into `Screen` (and the chat composer).
3. **Current location hung forever** on devices without network location. Fixed with a recent last-known fix first, `High` accuracy for the one-shot request, a 12 s timeout and a clear fallback message.
4. **The passenger screen didn't switch to live tracking** when the trip started (the booking detail wasn't refreshed on `trip.updated`).
5. **Smaller fixes:**
   - The driver pin has its own colour (`mapDriver`).
   - The location primer only appears when Android hasn't been asked yet.
   - "Complete trip" now asks for confirmation.
   - Copy: plurals, "at your destination", "Free for passengers", and consistent am/pm.

**Test results (2026-11-24)**

| Suite | Result |
|---|---|
| Unit (packages + API) | 140 passed |
| API e2e | 13 passed |
| DB invariants (PostGIS) | 11 passed |
| API integration, real Postgres + Redis + RustFS | 53 passed |
| Typecheck, lint | pass |
| Native Android debug build (Gradle, API 35 emulator) | builds, installs, runs |

The integration suite adds coverage for:

- publish → search → book → accept → confirm;
- seat contention under concurrency;
- object-level authorisation on bookings, trips, chat and location;
- live location rate limits and visibility;
- a whole trip over Socket.IO;
- ratings and the public-average threshold;
- the never-started-trip window.

**Manual check on Android (emulator):**

- **Passenger:** OTP sign-in → search → ride detail → request → accept arriving live → chat both ways (with redaction) → live driver position → arrived / on board / completed → rating.
- **Driver:** location permission prompt → current location labelled by reverse lookup → offer wizard → publish → start trip → device GPS samples stored every ~5 s → complete.

**Not verified / open**

1. **No Maps key yet:** Google map tiles have never been seen on a device. Set `MAPS_ANDROID_API_KEY` (restricted to `in.tripmate.app` + signing SHA-1) and rebuild. Server routing still uses the dev approximation until `GOOGLE_MAPS_API_KEY` is set.
2. **Location sharing is foreground-only:** it stops when the driver leaves the app. Background sharing needs a foreground service, `ACCESS_BACKGROUND_LOCATION` and the Play Console location declaration; planned with notifications.
3. **Not tested on a physical phone, a release build or Play Store signing** (an EAS profile exists).
4. **Push notifications:** none yet (Phase 5). Updates arrive only while the app is open.
5. **The worker must run for expiries and recurring trips** (`npm run dev:worker`). Locally it wasn't running before; now documented.
6. **Format check fails** on 177 files, including Phase 1–2 code (lines wider than the Prettier config). CI doesn't run it. A formatting-only commit is planned so it doesn't mix with feature diffs.
7. **Still open from Phase 2:**
   - CI has never run, and its audit gate will fail (see SECURITY.md §3);
   - no malware scanning of uploads;
   - Twilio untested live;
   - `DATA_ENCRYPTION_KEY` not yet in KMS.

**Next: Phase 4 plan (differentiators)**

1. **Daily Commute:** plans for weekday home↔work, a recommendation job reusing the matcher, and a weekly board (M-T2).
2. **ReturnRide:** linked outbound and return legs with independent status, alternatives for a missing return, and standing requests.
3. **Commute groups:** memberships, invites, join requests, schedule slots, group chat and history (M-C1…C6).
4. **BackupMatch:** when a driver cancels or no-shows, open a case, rank alternative rides, and ask the passenger to accept explicitly (never auto-book). Includes an audit trail (M-B1).
5. **Verification:** Android emulator flows for each, plus integration tests for the cancellation → BackupMatch path.
