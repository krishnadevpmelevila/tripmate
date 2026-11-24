# TripMate — Security

References: **OWASP ASVS 4.0 (target Level 2)** for the API and web apps, and **OWASP MASVS 2** for the mobile app.

## 1. Controls

The Status column shows what is implemented now (✅) and the phase that delivers the rest.

| Area | Control | Status |
|---|---|---|
| Config | Env validated at boot (Zod). Production/staging reject dev routing, dev sign-in shortcuts and wildcard CORS. Error messages never echo values | ✅ Phase 1 |
| Transport | HSTS, nosniff, frame-deny etc. via `helmet`; `x-powered-by` removed; CORS allow-list | ✅ Phase 1 |
| Input | Zod validation on every input (Standard Schema pipe); 100 KB body limit; prototype keys stripped | ✅ Phase 1 |
| SQL injection | Prisma parameterised queries; raw SQL only through tagged templates (`$queryRaw\`…\``), never string concatenation | ✅ Phase 1 |
| Errors | Uniform envelope; stack traces and connection details never returned; DB outage → 503 | ✅ Phase 1 |
| Logging | Structured JSON; request IDs; redaction of auth headers, cookies, OTPs, tokens, passwords, document numbers; query strings stripped (they can carry coordinates); request bodies never logged | ✅ Phase 1 |
| Error reporting | Sentry with request bodies, cookies, query strings and user info disabled | ✅ Phase 1 |
| Rate limiting | Redis-backed per-client limits shared across instances (120/min), 20/min on auth routes; fails open only for these general limits | ✅ Phase 2 |
| OTP | 6 digits from a CSPRNG; stored only as an HMAC bound to purpose + destination, under a hashed key (no phone numbers in Redis); 5-minute TTL; 5 attempts (atomic counter); single use even under concurrent verification; 30 s resend cooldown; 5/hour per number, 30/hour per IP, 10/hour per device; fails closed if Redis is down; never logged (the no-op SMS provider logs only a masked number) | ✅ Phase 2 |
| Sessions | 15-minute Ed25519 JWT access tokens with `kid` rotation (previous public keys accepted during rotation); opaque refresh tokens stored as HMACs, rotated on every use; reuse ⇒ the device session is revoked and audited; revocation takes effect immediately (Redis revocation list, DB fallback — never fails open); device list and remote sign-out | ✅ Phase 2 |
| Mobile token storage | Refresh token in `expo-secure-store` (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`); access token in memory only; web preview keeps secrets in memory (signed out on reload) | ✅ Phase 2 |
| AuthZ | Global auth guard (routes are private unless marked public); every user-owned query is scoped by owner, so other people's records return 404. Integration tests cover sessions, saved places, contacts, vehicles, uploads and documents. Admin RBAC with city scoping | ✅ users (Phase 2) / Phase 5 admin |
| Files | Presigned PUT bound to the exact SHA-256 and content type (store rejects any other bytes); completion checks size, checksum and magic bytes and deletes mismatches; private bucket; 5-minute owner-only download links with `attachment` disposition; DB CHECK on MIME and size. **Malware scanning is not integrated yet** (documents stay `scanStatus=PENDING`) | ✅ Phase 2 (scanning open) |
| Sensitive data | App-level AES-256-GCM (random IV, auth tag, versioned format) for saved-place addresses; TOTP secrets use the same in Phase 5. Key from `DATA_ENCRYPTION_KEY` (move to KMS before launch); disk/database encryption at rest; TLS in transit | ✅ Phase 2 |
| Location | Collected only with permission and only during active trips; visible only to trip participants and valid share links; purged after the retention period | Phase 3 / 5 |
| Step-up | Deleting the account, changing the recovery email and adding/editing emergency contacts require a fresh phone code (10-minute window per device session) | ✅ Phase 2 |
| Account recovery | Verified email → single-use 15-minute recovery token → verify new number → all other sessions revoked, account email notified; no account enumeration | ✅ Phase 2 |
| Admin | Separate admin users; argon2id passwords; mandatory TOTP; lockout; httpOnly SameSite=Strict cookies + origin check (CSRF); every sensitive action audited | Phase 5 |
| Audit | Append-only `audit_logs` and `booking_events` (DB trigger + INSERT/SELECT-only grants) | ✅ schema / Phase 5 usage |
| Supply chain | Lockfile; npm 11 install-script allow-list (`allowScripts` in package.json: only prisma and esbuild run; telemetry denied); `npm audit` / OSV scan in CI; Dependabot | ✅ allow-list / Phase 6 CI |
| Secrets | Never in the repo (`.env` git-ignored, `.env.example` only). Production secrets from AWS Secrets Manager / SSM | ✅ / Phase 6 |

## 2. Threat model

STRIDE-style. Each threat lists the asset, the attack, and the mitigations.

### T1. Fake driver accounts

- **Attack:** a person registers with a stolen or forged identity or vehicle documents to gain access to passengers.
- **Mitigations:**
  - Phone OTP on a device-bound session.
  - Manual review of identity, licence, RC, insurance and PUC before any ride can be published. `DriverVerification.status = APPROVED` is required server-side.
  - Document SHA-256 hashes are checked for reuse across accounts.
  - The vehicle registration is unique among active vehicles (DB index).
  - Expiry tracking automatically moves documents to `EXPIRED` and blocks publishing.
  - A verification badge is shown to passengers. Passengers can report a vehicle that doesn't match.
  - A future option is DigiLocker integration.

### T2. Account takeover

- **Attack:** OTP brute force, SIM swap, stolen refresh token.
- **Mitigations:**
  - OTP attempt limits and per-number, per-IP and per-device throttles, with exponential cooldown.
  - Refresh-token rotation with reuse detection, which revokes the whole session family.
  - The session list with remote logout.
  - New-device sign-in notifications.
  - Sensitive changes (phone, email, emergency contacts, account deletion) require a recent OTP.
  - Device-change heuristics feed the suspicious-activity queue.

### T3. Location disclosure

- **Attack:** learning where someone lives or works, or tracking them.
- **Mitigations:**
  - Saved locations are owner-only. Others see only `locality`.
  - Pickup points are public places along the route, never home addresses.
  - Live location is accepted only from the driver of an `IN_PROGRESS` or `DRIVER_ARRIVED` trip, and served only to participants and valid share tokens (hashed, expiring, revocable).
  - Location history is purged after 30 days.
  - Coordinates are stripped from logs (query strings removed) and from Sentry.
  - Match results show walking distances, not origins.
  - Users can block each other, which also hides them from each other's search results.

### T4. Booking manipulation

- **Attack:** IDOR on bookings, forcing illegal state transitions, confirming on someone else's behalf.
- **Mitigations:**
  - Every booking action checks that the actor is that booking's passenger or that trip's driver.
  - Transitions are validated by the shared state machine, including which actor may perform each one.
  - The `version` column gives optimistic concurrency.
  - Every transition writes an append-only `booking_events` row.

### T5. Seat overbooking

- **Attack:** a race between concurrent accepts or requests.
- **Mitigations:**
  - The conditional atomic `UPDATE … WHERE seats_booked + n <= seats_total`.
  - A DB CHECK constraint as a backstop.
  - The partial unique index allowing one live booking per passenger per trip.
  - DB tests run concurrent reservations (10 → 3 seats) and assert exactly 3 succeed.
  - Load tests in Phase 6.

### T6. Fraudulent cancellations

- **Attack:** drivers cancelling late to cherry-pick passengers, passengers no-showing, or abusing BackupMatch.
- **Mitigations:**
  - A cancellation reason is required.
  - The reliability score weights late cancellations and no-shows, and is visible to others.
  - Thresholds route accounts to admin review, with temporary suspension.
  - The BackupMatch audit trail plus booking events support dispute evidence.
  - Rate limits on cancel-and-rebook loops.

### T7. Malicious document uploads

- **Attack:** malware, polyglot files, oversized files, or SSRF through file URLs.
- **Mitigations:**
  - Direct-to-bucket presigned PUT with content-length and content-type conditions.
  - The bucket is private with no public ACLs.
  - The server never fetches user-supplied URLs.
  - Magic-byte validation and a malware scan (`scan_status`) before the file is visible to reviewers.
  - The DB restricts MIME types and size.
  - Admins view files via short-lived signed GETs with `Content-Disposition: attachment` for PDFs.

### T8. Unauthorised administrative access

- **Attack:** credential stuffing, insider misuse, privilege escalation, CSRF on the admin panel.
- **Mitigations:**
  - Separate admin identity store.
  - argon2id passwords plus mandatory TOTP, with lockout.
  - Short admin sessions held in httpOnly SameSite=Strict cookies, with origin checks.
  - RBAC with least-privilege roles and city scopes.
  - Every read of sensitive data (documents) and every mutation is audited.
  - The audit tables are append-only.
  - Optional IP allow-list or VPN for the admin host.
  - Admin pages send `noindex` and frame-deny headers.

### Other threats tracked

- **Harassment via chat:** no phone numbers are exchanged in-app; report and block; message rate limits.
- **Scraping of user profiles:** public profiles show only trust signals; endpoints are rate-limited.
- **Abuse of the Maps API key:** the key is server-side only, proxied with caching and quotas.
- **Denial of service via expensive search:** candidate caps, short timeouts and Redis caching.

## 3. Open dependency advisories (decision needed)

`npm audit --omit=dev` reports these as of 2026-11-21. CI fails on high-severity advisories, so CI is red until they're resolved or explicitly accepted:

| Advisory | Severity | Path | Assessment |
|---|---|---|---|
| ReDoS in `effect` Schema.TemplateLiteral | High | `@prisma/client` → `prisma` → `@prisma/config` → `effect` | Reached only when the Prisma CLI loads `prisma.config.ts` (trusted, repo-controlled input). Not on any request path. npm's only suggested fix is a downgrade to Prisma 6 |
| ReDoS in `minimatch` < 11.0.1 | Moderate | `expo` → `@expo/fingerprint` | Build-time tooling with repo-controlled globs. npm's suggested fix is a downgrade to Expo 52 |

Options:

1. Wait for patched Prisma 7.x / Expo 58.x releases.
2. Add `overrides` to force patched transitive versions, then re-test.
3. Formally accept the risk and switch the CI audit to an allow-list tool such as `audit-ci`.

## 4. Things we never log

OTPs, passwords, access or refresh tokens, cookies, identity document images or numbers, full addresses, precise coordinates from requests, or push tokens.

## 5. Reporting vulnerabilities

Until a public security contact exists, report issues privately to the maintainers; do not open public issues.
