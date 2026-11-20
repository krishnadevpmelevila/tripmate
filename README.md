# TripMate

**Share the ride. Make the journey better.**

TripMate is a carpooling and bikepooling platform for daily commuters, starting in Kochi, Kerala. Its core features:

- **Daily Commute:** recurring commute matching.
- **ReturnRide:** planning both directions of a commute.
- **BackupMatch:** alternatives when a driver cancels.
- Verified drivers and route-aware matching.

> **Status: Phase 1 (design & foundation) complete.**
>
> - **What works:** the monorepo, design system, database schema, API foundation (health, cities), and the mobile/admin/website scaffolds.
> - **Not yet built:** sign-in, rides and bookings (Phase 2 onward). See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).
>
> Regulated capabilities (public bookings, cost-sharing, payments) are **off by default** per city until legal review.

## Repository

```
apps/mobile      Expo (SDK 58) app — Android & iOS (+ web preview)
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
docker compose up -d                 # or: npm run db:local:init (no Docker) + redis-server
cp services/api/.env.example services/api/.env
npm run db:migrate && npm run db:seed
npm run dev:api        # API + OpenAPI at http://localhost:3000/api/docs
npm run dev:mobile     # Expo dev server (press w for web)
npm run dev:admin      # http://localhost:3001
npm run dev:website    # http://localhost:3002
```

## Quality

```bash
npm test                                   # unit tests (packages + API)
npm run test:e2e -w @tripmate/api          # API HTTP pipeline (no infrastructure needed)
DATABASE_URL=postgresql://tripmate:tripmate@localhost:5432/tripmate_test npm run db:migrate
TEST_DATABASE_URL=postgresql://tripmate:tripmate@localhost:5432/tripmate_test \
  npm run test:db                          # DB invariants on real PostGIS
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
