# TripMate — API Documentation

**Base URL:** `/api`. Versioned resources live under `/api/v1/…`, and health endpoints are unversioned.

An interactive OpenAPI UI is served at **`/api/docs`**. It is enabled by default in development and disabled in staging and production unless `OPENAPI_ENABLED=true`.

## Conventions

| Topic | Rule |
|---|---|
| Format | JSON, UTF-8. Request bodies are limited to 100 KB |
| Auth | `Authorization: Bearer <access token>` on everything except routes marked public |
| Validation | Zod schemas from `@tripmate/validation`. The mobile app uses the same schemas |
| Errors | `{ "error": { "code": "STRING", "message": "Human-readable", "requestId": "…", "details": [...] } }` |
| Request IDs | Send `x-request-id` (8–64 chars, `[A-Za-z0-9._-]`) or one is generated; it is echoed in the response header and in error bodies |
| Pagination | Cursor-based: `?cursor=…&limit=20` (max 100) → `{ items, nextCursor }` |
| Rate limits | 120 requests per minute per client (Redis-backed, shared by all instances); 20 per minute on `/v1/auth/*`; separate per-number, per-IP and per-device limits on codes. `429 RATE_LIMITED` |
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

## Implemented endpoints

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


## Authentication & sessions (Phase 2)

All routes require `Authorization: Bearer <accessToken>` unless marked **public**. Auth routes have an extra limit of 20 requests per minute per client.

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /v1/auth/otp/request` `{ phone, deviceId }` | public | Text a 6-digit sign-in code. `202 { expiresInSeconds: 300, resendAfterSeconds: 30 }`. The response is the same whether or not the number has an account |
| `POST /v1/auth/otp/verify` `{ phone, otp, device }` | public | Sign in or sign up. Returns `SignInResponse` (tokens, `user`, `isNewUser`, `deletionCancelled`) |
| `POST /v1/auth/refresh` `{ refreshToken }` | public | Rotate tokens. **Each refresh token works once**; replaying a used one ends that device session |
| `POST /v1/auth/logout` | ✅ | End this device's session (access token stops working immediately) |
| `POST /v1/auth/logout-all` | ✅ | End every session for the account |
| `POST /v1/auth/step-up/request` | ✅ | Text a code to the account phone before a sensitive change |
| `POST /v1/auth/step-up/verify` `{ otp }` | ✅ | Marks this session as re-verified for 10 minutes |
| `POST /v1/auth/recovery/request` `{ email }` | public | Lost-phone recovery: email a code to a **verified** account email (same response either way) |
| `POST /v1/auth/recovery/verify` `{ email, code }` | public | Returns a 15-minute, single-use `recoveryToken` |
| `POST /v1/auth/recovery/phone/request` `{ recoveryToken, phone }` | public | Text a code to the new number |
| `POST /v1/auth/recovery/phone/verify` `{ recoveryToken, phone, otp, device }` | public | Moves the account to the new number, ends all other sessions, emails the account, signs in |

**Tokens:**

- **Access token:** an Ed25519-signed JWT (`typ: at+jwt`, `kid` header, issuer `tripmate-api`, audience `tripmate-app`), valid for 15 minutes. The `sid` claim is the device session.
- **Refresh token:** opaque (`rt_…`), valid for 60 days, sliding.
- **Mobile apps** keep the refresh token in the Keychain/Keystore and refresh with a single shared request, never in parallel.

**OTP errors:**

| Code | HTTP | Meaning |
|---|---|---|
| `OTP_INVALID` | 400 | Wrong code; `details.attemptsRemaining` says how many tries are left |
| `OTP_EXPIRED` | 400 | The code expired, was already used, or was never requested |
| `OTP_LOCKED` | 429 | Five wrong attempts; request a new code |
| `OTP_COOLDOWN` | 429 | Wait before requesting another code |
| `OTP_RATE_LIMITED` | 429 | Too many codes; `details.retryAfterSeconds` says when to retry |

**Other auth errors:**

| Code | HTTP | Meaning |
|---|---|---|
| `INVALID_TOKEN` | 401 | The access token is invalid or expired |
| `SESSION_REVOKED` | 401 | The device session has ended |
| `INVALID_REFRESH_TOKEN` | 401 | The refresh token is invalid, expired or already used |
| `ACCOUNT_SUSPENDED` | 403 | The account is suspended |
| `STEP_UP_REQUIRED` | 403 | Re-verify with a code first |

## Account (Phase 2)

| Method & path | Purpose |
|---|---|
| `GET /v1/me` | The signed-in user (`Me`): profile (null until set up), role, city, verification, stats, `deletionScheduledFor` |
| `PATCH /v1/me` | Update `firstName` (required to create the profile), `lastName`, `gender`, `sameGenderRidesOnly`, `bio`, `rolePreference`, `preferredLanguage` (`en`/`ml`), `homeCitySlug`. Unknown fields are ignored |
| `DELETE /v1/me` | **Step-up required.** Schedules deletion (30-day grace), ends all sessions. Signing in again within 30 days cancels it |
| `GET /v1/me/sessions` · `DELETE /v1/me/sessions/:id` | List devices; sign one out (only your own) |
| `POST /v1/me/email` `{ email }` → `POST /v1/me/email/verify` `{ code }` | **Step-up required** to start. Adds or changes the recovery email |
| `GET·POST /v1/me/saved-locations`, `PATCH·DELETE /v1/me/saved-locations/:id` | Saved places (max 10; one each of HOME/OFFICE/COLLEGE). The street address is encrypted at rest; only the owner can read any of it |
| `GET /v1/me/emergency-contacts`, `POST`/`PATCH …/:id` (**step-up**), `DELETE …/:id` | Up to 3 contacts; can't be your own number |
| `GET /v1/me/blocks`, `PUT·DELETE /v1/me/blocks/:userId` | Block or unblock a member |

## Vehicles & verification (Phase 2)

| Method & path | Purpose |
|---|---|
| `GET·POST /v1/vehicles`, `GET·PATCH·DELETE /v1/vehicles/:id` | Up to 5 vehicles. The registration is normalised (`kl-07 ab 4821` → `KL07AB4821`), unique among active vehicles (`409 VEHICLE_ALREADY_REGISTERED`), and fixed once added. Seats are capped by city policy (`422 SEATS_EXCEED_POLICY`); bikes carry exactly one passenger |
| `GET /v1/verification` | `VerificationOverview`: identity, driver and per-vehicle requirement statuses, `canOfferRides`, `nextStep` |
| `POST /v1/documents/uploads` `{ type, vehicleId?, mimeType, sizeBytes, sha256 }` | Returns `{ uploadId, uploadUrl, headers, expiresAt }`. `uploadUrl` is a 15-minute presigned PUT that accepts **only** those exact bytes and content type |
| `PUT <uploadUrl>` (to storage, with the returned `headers`) | Upload the file directly to private storage |
| `POST /v1/documents` `{ uploadId, expiresAt?, numberLast4? }` | Server checks size, checksum and real file type (magic bytes), then creates the document (`PENDING` review). Expiry is required where the city requires it |
| `GET /v1/documents` · `GET /v1/documents/:id/file` | Your current documents; a 5-minute download link for one of your own |

**Document rules:**

- Identity documents (any government photo ID) and the driving licence belong to the person.
- RC, insurance and PUC belong to a vehicle (`422 VEHICLE_REQUIRED` / `VEHICLE_NOT_ALLOWED` if attached wrongly).
- A new upload supersedes the previous one of the same type.

**Statuses:**

- A **driver** is `APPROVED` when identity and driving licence are approved.
- A **vehicle** is `APPROVED` when all its required documents are approved and unexpired.
- **Ride publishing** (Phase 3) requires both.
- **Expiry:** approved documents past their expiry date become `EXPIRED` in a daily job, which downgrades the vehicle or driver.

## Core mobility (Phase 3)

### Places and routes

These are proxied so the Maps key never ships in the app. They're limited to 90 requests per minute per user.

| Method & path | Purpose |
|---|---|
| `GET /v1/places/autocomplete?q=&sessionToken=&lat=&lng=` | Place suggestions (Google Places API (New), biased to India) |
| `GET /v1/places/:placeId` | Name, address, locality, coordinates |
| `GET /v1/places/reverse?lat=&lng=` | Label for a GPS point: `{ label: "Near <nearest landmark>", locality }`, or `"Pinned location"` when nothing is within 300 m (Google) / 2 km (dev). Cached per ~110 m |
| `POST /v1/routes/preview` `{ origin, destination }` | Up to 3 driving routes (polyline, distance, duration). `approximate: true` means the development provider |

### Ride offers (driver)

| Method & path | Purpose |
|---|---|
| `POST /v1/ride-offers` | Publish a one-off (`schedule.type = ONE_OFF`, `departureAt`) or weekly (`RECURRING`, `days`, `departureTime` in city time, `startDate`, `endDate?`) ride |
| `GET /v1/ride-offers` · `GET /v1/ride-offers/:id` | Your rides with upcoming trips |
| `POST /v1/ride-offers/:id/pause` · `/resume` · `DELETE /v1/ride-offers/:id` | Pausing or ending withdraws unbooked upcoming trips; booked trips stay until the driver cancels them |

Publishing a ride requires all of the following:

- The city is open: `RIDE_SHARING_NOT_OPEN`, or `PILOT_ONLY` for non-pilot members in a pilot city.
- The driver and the vehicle are approved: `DRIVER_NOT_VERIFIED` / `VEHICLE_NOT_VERIFIED`.
- Bike pooling is enabled for bike rides: `BIKE_POOLING_UNAVAILABLE`.
- Seats are within the vehicle's capacity and the city's cap: `TOO_MANY_SEATS`.
- Pickup radius and detour are within city policy: `OUTSIDE_POLICY`.
- Both ends are inside a service area: `OUTSIDE_SERVICE_AREA`.
- Any contribution is within the cost-sharing cap: `COST_SHARING_DISABLED`, or `CONTRIBUTION_ABOVE_CAP` with `details.maxPerSeat`.
- The trip doesn't overlap the driver's other trips: `TRIP_OVERLAP`.

Weekly rides create trips 14 days ahead; a daily job extends them.

### Search

`POST /v1/search` `{ origin, destination, departAt, flexibilityMinutes?, seats?, vehicleType?, maxWalkMeters? }` returns ranked `MatchResult`s. Each result has:

- a score from 0 to 100, with reasons;
- pickup and drop-off points, walking distances and ETAs;
- the contribution for the passenger's share of the route;
- the driver's public profile;
- the vehicle, with its registration masked.

The search is saved, and `matchId` is what you book. It is limited to 30 per minute.

Ranking works like this:

1. PostGIS finds trips whose route passes within reach of both points, in the right direction.
2. Hard filters remove trips where the members have blocked each other, where a same-gender preference isn't met, where verification is missing, where there aren't enough seats, and the passenger's own trips.
3. Pickups beyond walking distance require a driver detour, which is measured with routing for the top 10 candidates only.
4. The score uses the city's weights.

### Bookings

| Method & path | Who | Purpose |
|---|---|---|
| `POST /v1/bookings` `{ matchId, seats, message? }` | passenger | Request seats (`REQUESTED`). Auto-accepted if the driver chose that |
| `GET /v1/bookings?when=upcoming\|past` | passenger | Your bookings |
| `GET /v1/bookings/:id` | passenger or driver | Booking with history; vehicle registration revealed once confirmed |
| `POST /v1/bookings/:id/accept` · `/reject` | driver | Accepting reserves seats atomically (`409 NO_SEATS_LEFT` if they're gone). With no contribution the booking is confirmed at once |
| `POST /v1/bookings/:id/confirm` | passenger | Agree to the contribution shown (`ACCEPTED → CONFIRMED`) |
| `POST /v1/bookings/:id/cancel` `{ reason, note? }` | either | Reasons depend on the role; no-show needs `DRIVER_ARRIVED` plus 5 minutes |
| `POST /v1/bookings/:id/rating` `{ stars, tags?, comment? }` | either | Once per person, within 7 days of completion |

Member summaries shown to other members (`driver`, `passenger`) carry `ratingAverage: null` until the member has at least **3** ratings. Before that, the average would reveal what one co-traveller gave. `ratingCount` is always present; a member's own `/v1/me` shows their exact average.

Unanswered requests and unconfirmed acceptances expire automatically; expiring an acceptance releases its seats.

### Trips (driver)

| Method & path | Purpose |
|---|---|
| `GET /v1/trips?when=` · `GET /v1/trips/:id` | Your trips with passengers and pending requests |
| `POST /v1/trips/:id/start` | Up to 30 minutes before departure; unanswered requests expire |
| `POST /v1/trips/:id/bookings/:bookingId/arrived\|picked-up\|dropped-off` | Per-passenger steps |
| `POST /v1/trips/:id/complete` | Drops off anyone still on board; anyone never picked up is cancelled |
| `POST /v1/trips/:id/cancel` `{ reason, note? }` | Before the start: every booking is cancelled with the reason, seats are released, passengers are told, and the cancellation is audited |
| `POST /v1/trips/:id/location` | Driver position while `IN_PROGRESS`; at most one every 3 s (`429`) |
| `GET /v1/trips/:id/location` | Latest position, for the driver and passengers on an active trip only |

### Chat

| Method & path | Purpose |
|---|---|
| `GET /v1/conversations/:id/messages?before=` | Participants only |
| `POST /v1/conversations/:id/messages` `{ kind: TEXT\|QUICK_REPLY, body }` | 30 per minute. Phone numbers and emails in text are replaced with "[number hidden]" / "[email hidden]". Open from acceptance until 24 h after the trip |

### Realtime (Socket.IO)

The namespace is `/rt`. Connect with `auth: { token: <accessToken> }`; invalid tokens are disconnected.

- Every client joins `user:{id}` automatically.
- Emit `subscribe` with `{ room: "trip:<id>" | "conversation:<id>" }`. The reply is `{ ok: false }` unless you're a participant.

Server events:

| Event | Delivered to |
|---|---|
| `booking.updated` | User |
| `trip.updated` | User and trip rooms |
| `trip.location` | Trip room |
| `message.created` | Conversation room |

Redis carries these events between API instances. Clients re-fetch over REST, which is the source of truth.

## Planned API surface

Endpoints are listed by the phase that delivers them. Object-level authorisation applies everywhere: users only ever reach their own resources, or resources they participate in.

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
