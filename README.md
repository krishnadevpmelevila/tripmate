# TripMate

**Share the ride. Make the journey better.**

TripMate is a carpooling and bikepooling platform for daily commuters, starting in Kochi, Kerala. Its core features:

- **Daily Commute:** recurring commute matching.
- **ReturnRide:** planning both directions of a commute.
- **BackupMatch:** alternatives when a driver cancels.
- Verified drivers and route-aware matching.

> **Status: Phase 2 (user management) complete.**
>
> - **What works:** phone sign-in, sessions, profiles, vehicles, and document upload and verification, in the API and the mobile app.
> - **Not yet built:** ride search, offers and bookings (Phase 3 onward). See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).
>
> Regulated capabilities (public bookings, cost-sharing, payments) are **off by default** per city until legal review.

## Repository

```
apps/mobile      Expo (SDK 58) native app — Android first; iOS later (web build is a dev preview only)
apps/admin       Next.js 16 admin dashboard            :3001
apps/website     Next.js 16 public website             :3002
services/api     NestJS 12 API, Prisma 7 + PostGIS     :3000
packages/types   Shared enums & DTO types
packages/validation  Zod schemas shared by API and clients
packages/shared  Domain logic (booking state machine)
packages/ui      Design tokens (TS + CSS variables)
infrastructure/  Dockerfiles, deployment templates
docs/            Product, architecture, database, API, security docs + screen designs
```

## Prerequisites

- **Node 22.12+.**
- **npm 11.** npm 10.9 crashes resolving this lockfile (an arborist peer-set bug). Use `npx npm@11 install`, or upgrade with `npm i -g npm@11`.
- **Docker with the compose plugin**, or a local PostgreSQL 16+ with PostGIS 3 and Redis 7. Without Docker, `npm run db:local:init` creates a user-owned PostGIS cluster in `.data/` (Debian/Kali: `sudo apt install postgresql-18-postgis-3` first).

## Getting started

```bash
npx npm@11 install
npm run build:packages
docker compose up -d                 # PostGIS, Redis, RustFS (S3), Mailpit (http://localhost:8025)
cp services/api/.env.example services/api/.env
npm run db:migrate && npm run db:seed && npm run db:seed:dev
npm run dev:api        # API + OpenAPI at http://localhost:3000/api/docs
npm run dev:worker     # scheduled jobs: request expiry, recurring rides, retention (separate terminal)
npm run android -w @tripmate/mobile   # builds and installs the Android debug app on an emulator/phone, starts Metro
# Sign in with +91 90000 00001 (seeded) or 00009 (new) using DEV_TEST_OTP from your .env
npm run dev:admin      # http://localhost:3001
npm run dev:website    # http://localhost:3002
```

## Android development

The mobile app is a native Android app (iOS is planned later; the Expo web build is only a development preview).

- **Requirements:** the Android SDK (`ANDROID_HOME`, e.g. `~/Android/Sdk`) with an Android 35 **Google APIs** image (needed for Google Maps), and a JDK supported by Gradle 9.
- **Emulator:** create one with `avdmanager create avd -n tripmate_pixel -k "system-images;android-35;google_apis;x86_64" -d pixel_6`.
- **Reaching the API:** the emulator reaches your computer as `10.0.2.2`, so set:
  - `apps/mobile/.env`: `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`
  - `services/api/.env`: `S3_PUBLIC_ENDPOINT=http://10.0.2.2:9000` (document uploads)
- **Physical phone:** use your computer's LAN IP instead of `10.0.2.2`.
- **Maps:** Google map tiles need `MAPS_ANDROID_API_KEY` when the native app is built (`npm run android` again after setting it). Without a key the app draws a tile-free route sketch instead, because the Google renderer would crash on startup.
- **Keyboard:** Android 15+ draws edge-to-edge and no longer resizes the window for the keyboard; the shared `Screen` component pads for it, so build forms inside `Screen`.
- **Release builds:** `eas build --profile preview` produces an installable test APK; `--profile production` produces a Play Store AAB.

## Quality

```bash
npm test                                   # unit tests (packages + API)
npm run test:e2e -w @tripmate/api          # API HTTP pipeline (no infrastructure needed)
DATABASE_URL=postgresql://tripmate:tripmate@localhost:5432/tripmate_test npm run db:migrate
export TEST_DATABASE_URL=postgresql://tripmate:tripmate@localhost:5432/tripmate_test
npm run test:db                            # DB invariants on real PostGIS
npm run test:int                           # API against real Postgres + Redis + S3 (flushes Redis db 15)
npm run typecheck
npm run lint
```

## Documentation

| Document | Contents |
|---|---|
| [PRD](docs/PRD.md) | Product requirements, regulatory posture, metrics |
| [Architecture](docs/ARCHITECTURE.md) | System design, modules, matching pipeline, seat allocation, repository structure |
| [Screen inventory](docs/SCREEN_INVENTORY.md) | Every mobile/admin/web screen by phase |
| [Design system](docs/DESIGN_SYSTEM.md) · [screen designs](docs/design/screens.html) | Tokens, components, high-fidelity key screens |
| [Database](docs/DATABASE.md) | Schema decisions, PostGIS approach, constraints |
| [API](docs/API_DOCUMENTATION.md) | Conventions, implemented and planned endpoints |
| [Security](docs/SECURITY.md) | Controls and threat model |
| [Deployment](docs/DEPLOYMENT.md) | Local setup, target AWS topology, release process |
| [Environment variables](docs/ENVIRONMENT_VARIABLES.md) | Every variable, per app |
| [Implementation plan](docs/IMPLEMENTATION_PLAN.md) | Phases, milestones, phase reports |
