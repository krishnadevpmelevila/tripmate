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

### Phase 1 — Design & foundation ✅ (this phase)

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

### Phase 2 — User management

| # | Deliverable |
|---|---|
| 2.1 | Phone OTP auth: HMAC-hashed OTP in Redis, TTL, attempt limits, per-phone/IP/device rate limits, SMS provider interface |
| 2.2 | JWT access tokens (asymmetric keys, `kid` rotation) + refresh token rotation with reuse detection; device sessions; logout; logout-all |
| 2.3 | Profiles, saved locations (privacy-preserving), emergency contacts, role preference, language |
| 2.4 | Email add/verify; account recovery; account deletion with grace period + anonymisation job |
| 2.5 | Vehicles CRUD; document upload via presigned S3 URLs with type/size limits and magic-byte verification; verification workflow & expiry jobs |
| 2.6 | Mobile: onboarding flow (M-A1…A7), profile, vehicles, verification centre, settings/sessions |
| 2.7 | Tests: auth flows, rate limits, token reuse detection, object-level authz on vehicles/documents |

### Phase 3 — Core mobility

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
