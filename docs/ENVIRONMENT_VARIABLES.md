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
| `TOKEN_HASH_SECRET` | prod | dev fallback | HMAC key (≥ 32 chars) for OTPs, refresh tokens and recovery tokens. Rotating it signs everyone out |
| `DATA_ENCRYPTION_KEY` | prod | dev fallback | 32 bytes, base64. AES-256-GCM key for saved-place addresses. **Changing it makes existing ciphertext unreadable** — plan re-encryption before rotating |
| `JWT_PRIVATE_KEY` | prod | ephemeral in dev | Ed25519 private key (PKCS#8 PEM; `\n` escapes allowed). Without it, development uses a key that changes on every restart |
| `JWT_KEY_ID` | | `dev` | `kid` written into tokens |
| `JWT_PREVIOUS_PUBLIC_KEYS` | | — | JSON `{ "kid": "PEM" }` of retired keys still accepted while old tokens expire |
| `ACCESS_TOKEN_TTL_SECONDS` | | `900` | 60–3600 |
| `REFRESH_TOKEN_TTL_DAYS` | | `60` | Sliding lifetime of a device session |
| `SMS_PROVIDER` | | `noop` | `noop` (sends nothing; rejected when deployed) or `twilio` |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_MESSAGING_SERVICE_SID` | with twilio | — | The Messaging Service must have DLT-registered sender IDs/templates for Indian numbers. The integration is unit-tested against the documented REST API, but not yet exercised against a live account |
| `EMAIL_PROVIDER` | | `noop` | `noop` (rejected when deployed) or `smtp` |
| `SMTP_URL` | with smtp | — | e.g. `smtp://localhost:1025` (Mailpit) or `smtps://user:pass@email-smtp.ap-south-1.amazonaws.com:465` (SES) |
| `EMAIL_FROM` | | `TripMate <no-reply@tripmate.local>` | Sender |
| `S3_REGION` | | `ap-south-1` | Use `us-east-1` with the local RustFS server (it rejects other regions) |
| `S3_ENDPOINT` | | AWS | S3-compatible endpoint for server-side calls (`http://localhost:9000` locally) |
| `S3_PUBLIC_ENDPOINT` | | `S3_ENDPOINT` | Endpoint written into upload/download URLs; set to your LAN IP when testing on a phone |
| `S3_FORCE_PATH_STYLE` | | `false` | `true` for RustFS/MinIO-style servers |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | | default chain | Omit on AWS to use the task role |
| `S3_PRIVATE_BUCKET` | | `tripmate-private-dev` | Private bucket for documents |
| `S3_AUTO_CREATE_BUCKET` | | `false` | Development convenience; rejected when deployed |
| `DEV_TEST_PHONES` | | — | Development only: comma-separated numbers that sign in with `DEV_TEST_OTP` and receive no SMS. Rejected in staging and production |
| `DEV_TEST_OTP` | | — | Development only: the 6-digit code for those numbers. Never logged |

Generate real secrets with `npm run keys:generate -w @tripmate/api` (prints them; never commit the output).

The worker (`node dist/worker.js`) reads the same variables as the API.

Only the database and integration tests read the following:

| Variable | Description |
|---|---|
| `TEST_DATABASE_URL` | A dedicated PostGIS database with migrations applied (`tripmate_test` from compose), used by `npm run test:db` and `npm run test:int`. Tests create rows |
| `TEST_REDIS_URL` | Default `redis://127.0.0.1:6379/15`. **This database is flushed between tests** |
| `TEST_S3_ENDPOINT` | Default `http://127.0.0.1:9000` (RustFS); bucket `tripmate-test` is created automatically |

Additional variables arrive with each phase and will be added here:

| Phase | Variables |
|---|---|
| 5 | `FCM_*` (push notifications) |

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
