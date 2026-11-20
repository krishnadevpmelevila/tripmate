# TripMate — API Documentation

**Base URL:** `/api`. Versioned resources live under `/api/v1/…`, and health endpoints are unversioned.

An interactive OpenAPI UI is served at **`/api/docs`**. It is enabled by default in development and disabled in staging and production unless `OPENAPI_ENABLED=true`.

## Conventions

| Topic | Rule |
|---|---|
| Format | JSON, UTF-8. Request bodies are limited to 100 KB |
| Auth (Phase 2+) | `Authorization: Bearer <access token>` |
| Validation | Zod schemas from `@tripmate/validation`. The mobile app uses the same schemas |
| Errors | `{ "error": { "code": "STRING", "message": "Human-readable", "requestId": "…", "details": [...] } }` |
| Request IDs | Send `x-request-id` (8–64 chars, `[A-Za-z0-9._-]`) or one is generated; it is echoed in the response header and in error bodies |
| Pagination | Cursor-based: `?cursor=…&limit=20` (max 100) → `{ items, nextCursor }` |
| Rate limits | 120 requests per minute per IP by default (Phase 1, per instance). Stricter auth buckets in Phase 2. `429 RATE_LIMITED` |
| Time | ISO 8601 with offset. Local times are `HH:mm` in the city's timezone |
| Money | Decimal string plus a `currency` |

### Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_FAILED` | 400 | `details` lists `path: message` items |
| `UNAUTHENTICATED` | 401 | Missing or expired token |
| `FORBIDDEN` | 403 | Not allowed for this user or object |
| `NOT_FOUND`, `CITY_NOT_FOUND`, … | 404 | Resource missing (or not visible to you) |
| `CONFLICT` | 409 | e.g. no seats left, illegal state transition |
| `PAYLOAD_TOO_LARGE` | 413 | Body above the limit |
| `RATE_LIMITED` | 429 | Slow down |
| `SERVICE_UNAVAILABLE` | 503 | A dependency is down; retry after the `Retry-After` header |
| `INTERNAL_ERROR` | 500 | Unexpected error; details are logged, never returned |

## Implemented endpoints (Phase 1)

### `GET /api/health/live`

Liveness probe. `200 { "status": "ok" }`.

### `GET /api/health/ready`

Readiness probe. Returns `200` when all dependencies are reachable and `503` otherwise, with the same body shape. It is `Cache-Control: no-store`.

```json
{
  "status": "ok",
  "version": "0.1.0",
  "uptimeSeconds": 42,
  "checks": {
    "database": { "status": "ok", "latencyMs": 3, "message": "postgis 3.5.2" },
    "redis": { "status": "ok", "latencyMs": 1 }
  }
}
```

Failures report only `"unreachable"` or `"timeout"`, never connection details.

### `GET /api/v1/cities`

Active cities with their public configuration. `Cache-Control: public, max-age=300`.

```json
[{
  "id": "0193…", "slug": "kochi", "name": "Kochi", "state": "Kerala", "countryCode": "IN",
  "timezone": "Asia/Kolkata", "currency": "INR", "locales": ["en-IN", "ml-IN"],
  "supportedVehicleTypes": ["CAR", "BIKE"], "bookingMode": "DISABLED",
  "center": { "lat": 10.0159, "lng": 76.3419 }, "isActive": true
}]
```

`bookingMode` comes from the city's regulatory policy. A city without a policy reports `DISABLED`. Boundaries and internal policy values are not exposed.

### `GET /api/v1/cities/:slug`

A single active city. Errors: `400 VALIDATION_FAILED` (bad slug format) or `404 CITY_NOT_FOUND`.

## Planned API surface

Endpoints are listed by the phase that delivers them. Object-level authorisation applies everywhere: users only ever reach their own resources, or resources they participate in.

### Phase 2 — accounts

```
POST   /v1/auth/otp/request          { phone }                       → 202 (rate-limited per phone/IP/device)
POST   /v1/auth/otp/verify           { phone, otp, device }          → { accessToken, refreshToken, user }
POST   /v1/auth/refresh              { refreshToken }                → rotated pair (reuse ⇒ family revoked)
POST   /v1/auth/logout               | POST /v1/auth/logout-all
GET    /v1/me                        | PATCH /v1/me | DELETE /v1/me (30-day grace)
GET    /v1/me/sessions               | DELETE /v1/me/sessions/:id
POST   /v1/me/email                  | POST /v1/me/email/verify
CRUD   /v1/me/saved-locations        | /v1/me/emergency-contacts | /v1/me/blocks
CRUD   /v1/vehicles
POST   /v1/documents/upload-url      { type, vehicleId?, mimeType, sizeBytes, sha256 } → presigned PUT
POST   /v1/documents/:id/complete    → triggers scan + review queue
GET    /v1/verification              → requirements checklist + statuses
```

### Phase 3 — core mobility

```
GET    /v1/places/autocomplete?q=   | GET /v1/places/:placeId        (proxied, cached, key never on device)
POST   /v1/routes/preview            { origin, destination }         → alternatives with polyline/distance/duration
CRUD   /v1/ride-offers               (one-off & recurring)           | POST /v1/ride-offers/:id/pause|resume
GET    /v1/trips/:id                 | GET /v1/trips/:id/requests (driver)
POST   /v1/search                    { origin, destination, window, seats, vehicleType } → ranked matches + reasons
POST   /v1/bookings                  { tripId, matchId, seats, pickup, dropoff, message } → REQUESTED
POST   /v1/bookings/:id/accept|reject|confirm|cancel
POST   /v1/trips/:id/arrive|start|stops/:stopId/complete|complete|cancel
GET    /v1/conversations/:id/messages | POST …/messages
POST   /v1/bookings/:id/rating
WS     /rt  (rooms: user:{id}, trip:{id}, conversation:{id})
```

### Phase 4 — differentiators

```
CRUD   /v1/commute-plans             | GET /v1/commute-plans/:id/recommendations | GET …/week?start=
POST   /v1/commute-plans/:id/book-week
POST   /v1/journey-plans             (ReturnRide: both legs) | GET /v1/journey-plans/:id (derived status)
CRUD   /v1/groups                    | POST /v1/groups/:id/invites|join|requests/:userId/approve|leave
DELETE /v1/groups/:id/members/:userId (owner/admin) | PUT /v1/groups/:id/schedule
GET    /v1/backup-cases/:id          | POST /v1/backup-cases/:id/candidates/:cid/accept | POST …/dismiss
```

### Phase 5 — trust and admin

```
POST   /v1/safety/reports            | POST /v1/safety/sos | POST /v1/trips/:id/shares | GET /share/:token (public, expiring)
GET    /v1/notifications             | POST /v1/notifications/read | PUT /v1/me/notification-preferences
POST   /v1/devices                   (push token registration)
/admin/v1/*                          separate audience; password + TOTP; RBAC + city scope; every mutation audited
```
