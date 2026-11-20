# TripMate — Deployment

> Phase 1 delivers container images and local infrastructure. The production infrastructure templates and CI/CD pipelines are Phase 6 deliverables; this document describes the target, and marks what exists today.

## Local development

```bash
docker compose up -d                       # PostGIS 17 + Redis 7.4 (requires Docker with the compose plugin)
cp services/api/.env.example services/api/.env
npm run build:packages
npm run db:migrate && npm run db:seed      # schema + Kochi reference data
npm run db:seed:dev                        # optional DEV users (local only)
npm run dev:api                            # http://localhost:3000/api/docs
npm run dev:admin                          # http://localhost:3001
npm run dev:website                        # http://localhost:3002
npm run dev:mobile                         # Expo; press w for web, or scan with a dev build
```

Without Docker, any PostgreSQL 16+ with the PostGIS 3 extension works. On Debian/Kali:

```bash
sudo apt install postgresql-18-postgis-3   # once
npm run db:local:init                      # user-owned cluster in .data/postgres on 127.0.0.1:5432,
                                           # databases tripmate + tripmate_test
npm run db:local:start | db:local:stop     # later sessions
redis-server --bind 127.0.0.1 --save ""    # Redis, if not using compose
```

## Target production topology (AWS-compatible)

```
Route 53 ─ CloudFront ─┬─ S3 (website static export) 
                       └─ ALB ─┬─ ECS Fargate: api (2+ tasks, autoscaled on CPU/RPS)
                               └─ ECS Fargate: admin (Next.js, behind VPN/IP allow-list)
                      ECS Fargate: worker (BullMQ processors, 1+ tasks)
                      RDS PostgreSQL 16 + PostGIS (Multi-AZ, encrypted, PITR)
                      ElastiCache Redis (TLS, auth)
                      S3 private bucket (documents, KMS) + public bucket (avatars via CloudFront signed URLs)
                      Secrets Manager / SSM, CloudWatch logs, Sentry, FCM, SES, SMS provider (DLT-registered)
Mobile: EAS Build → App Store / Play Store; EAS Update for JS-only patches
```

## Images

| Image | File | Status |
|---|---|---|
| API (and the worker in later phases) | `infrastructure/docker/api.Dockerfile` (`runtime` target) | Built and smoke-tested locally (runs as `node`; ready check passes against PostGIS + Redis). 647 MB — slimming is a Phase 6 task. Not yet built in CI |
| Migration job | the same Dockerfile, `--target migrate` (runs `prisma migrate deploy`) | Verified locally. Run as a one-off task before each release |
| Admin, website | Next.js standalone output | Phase 6 |

## Release process (target)

1. CI runs: typecheck, lint, unit, e2e, DB tests (PostGIS service container), dependency audit, then builds the images.
2. Deploy to staging, then smoke tests and a ZAP baseline scan.
3. Run the migration task (`--target migrate`) against production. Migrations must be backward-compatible with the running version (expand/contract).
4. Rolling deploy of the API and worker. The ALB health check is `/api/health/ready`; the container liveness check is `/api/health/live`.
5. Mobile: `eas build --profile production`, staged rollout in the stores.

## Production checklist

- `NODE_ENV=production`, `TRUST_PROXY=true`, explicit `CORS_ORIGINS`, `ROUTING_PROVIDER=google`, and no `DEV_*` variables (the API refuses to boot otherwise).
- Run the reference seed once per environment. **Never** run the dev seed; it refuses to anyway.
- Database grants: the application role has `INSERT, SELECT` only on `audit_logs` and `booking_events`.
- City policy: keep `booking_mode = DISABLED` until legal sign-off. Enable `PILOT` with an allow-listed cohort first.
- Backups: RDS PITR (35 days), with a restore drill each quarter.
