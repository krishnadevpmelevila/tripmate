# TripMate — Environment Variables

Each app has an `.env.example`. Copy it to `.env` (which is git-ignored). Secrets are never committed.

## API (`services/api`)

The API validates these at boot (`src/config/env.schema.ts`) and refuses to start if any are invalid.

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | | `development` | `development` \| `test` \| `staging` \| `production` |
| `PORT` | | `3000` | HTTP port |
| `APP_VERSION` | | `0.1.0` | Reported in health checks, logs and Sentry |
| `LOG_LEVEL` | | `info` | pino level (`fatal`…`trace`, `silent`) |
| `TRUST_PROXY` | | `false` | Set `true` behind a load balancer so client IPs (rate limits) are correct |
| `DATABASE_URL` | ✅ | — | `postgresql://…`. PostGIS required |
| `REDIS_URL` | ✅ | — | `redis://` or `rediss://` |
| `CORS_ORIGINS` | | (none) | Comma-separated allowed browser origins. `*` is rejected in staging and production |
| `OPENAPI_ENABLED` | | on in dev, off when deployed | Serves `/api/docs` |
| `SENTRY_DSN` | | — | Enables error reporting (PII collection disabled) |
| `ROUTING_PROVIDER` | | `dev-approx` | `google` or `dev-approx`. `dev-approx` (a labelled local approximation) is rejected in staging and production. Used from Phase 3 |
| `GOOGLE_MAPS_API_KEY` | when `google` | — | Server-side key (Routes, Places, Geocoding). Never shipped to clients |
| `DEV_TEST_PHONES` | | — | Development only: comma-separated test numbers that can sign in with `DEV_TEST_OTP`. Rejected in staging and production (Phase 2) |
| `DEV_TEST_OTP` | | — | Development only: a 6-digit code for the test phones. Never logged |

Only the database tests read the following:

| Variable | Description |
|---|---|
| `TEST_DATABASE_URL` | A PostGIS database with migrations applied, used by `npm run test:db`. Use a dedicated database: tests create and delete rows |

Additional variables arrive with each phase and will be added here:

| Phase | Variables |
|---|---|
| 2 | `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEYS` / `JWT_KEY_ID`, `OTP_HMAC_SECRET`, `DATA_ENCRYPTION_KEY` (or a KMS key ARN), `S3_*`, `SMS_PROVIDER` / credentials |
| 5 | `FCM_*`, `SMTP_*` / SES |

## Mobile (`apps/mobile`)

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_API_URL` | API base URL. Use `http://10.0.2.2:3000` on the Android emulator, or your LAN IP on a device. **Public**: inlined into the app bundle, so never put secrets in `EXPO_PUBLIC_*` |

## Admin (`apps/admin`)

| Variable | Description |
|---|---|
| `TRIPMATE_API_URL` | Server-side only. The API base URL as reachable from the admin server |

## Website (`apps/website`)

No variables in Phase 1. Store links (`NEXT_PUBLIC_APP_STORE_URL`, `NEXT_PUBLIC_PLAY_STORE_URL`) will be added when listings exist.
