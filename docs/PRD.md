# TripMate — Product Requirements Document

> "Share the ride. Make the journey better."

| | |
|---|---|
| Status | Draft v1 (Phase 1) |
| Launch market | Kochi, Kerala, India |
| Platforms | Android, iOS (Expo), Admin web (Next.js), Public website (Next.js) |
| Owner | Product |

---

## 1. Problem

Kochi's daily commute is concentrated on a small number of corridors: Aluva–Edappally–Kakkanad (Infopark, SmartCity), Vyttila–Kakkanad, Tripunithura–Kakkanad, Angamaly–Kalamassery, Fort Kochi–Ernakulam. Most private cars on these corridors carry one person, and most two-wheelers carry one rider. Public transport (Metro, Water Metro, buses) covers trunk routes but not the first/last few kilometres into IT parks and colleges.

People already share rides informally — via office WhatsApp groups, college friends and neighbours — but this is:

- **Hard to discover**: you only find partners inside your existing social circle.
- **Unreliable**: when the driver cancels, the passenger is stranded, usually at 6 PM on the way home.
- **One-directional**: an arrangement for the morning says nothing about getting back.
- **Low-trust**: there's no verification, rating, or safety net for strangers.

## 2. Product vision

TripMate is a **commute network**, not a taxi app. It connects people travelling in similar directions so they can share a car or bike and split running costs lawfully, with first-class support for the *regular, two-way, every-weekday* nature of commuting.

### Defining strengths (in priority order)

1. Easy ride discovery.
2. Reliable route matching (road-route aware, explainable).
3. Recurring commute networks (Daily Commute + Commute Groups).
4. Combined return-journey planning (ReturnRide).
5. Alternative ride matching when a driver cancels (BackupMatch).
6. Trust and safety.
7. Excellent mobile UX.
8. Scalable multi-city architecture.

### Non-goals (v1)

- On-demand, taxi-style hailing.
- Commercial transportation, or drivers earning a profit.
- In-app payment collection or commission (built as a disabled, modular capability — see §9).
- Inter-city long-distance trips beyond the configured service area.

## 3. Users and segments

| Segment | Typical journey | Primary need |
|---|---|---|
| IT employee (passenger) | Aluva → Infopark, 8:00 / 18:00, Mon–Fri | Reliable two-way commute; avoid stranding |
| IT employee (car owner) | Tripunithura → SmartCity | Offset fuel costs; known, verified co-riders |
| College student | Edappally → CUSAT | Cheap, safe, same-gender option |
| Office commuter | Kalamassery → MG Road | Last-mile from Metro, predictable time |
| Bike owner | Kakkanad → Vyttila | One pillion, small detour |
| Town-to-hub traveller | Angamaly → Kakkanad | Long corridor, few options |

**Personas used in design:** *Anjali* (QA engineer, passenger, Aluva → Infopark), *Rahul* (developer, drives a hatchback, Tripunithura → Infopark), *Fathima* (M.Tech student, bike pillion, Edappally → CUSAT).

A single account can act as **driver, passenger, or both**. The selected role is a preference that changes the default home screen; it never restricts the account.

## 4. Regulatory posture (must read)

TripMate must operate within Indian motor vehicle, aggregator, insurance and data-protection rules. Specific requirements (for example, the Motor Vehicle Aggregator Guidelines, state rules for carpooling with private vehicles, two-wheeler pillion rules, and the DPDP Act 2023) **must be reviewed by counsel before launch**. The product is built so that every regulated capability can be switched on or off per city without a code change:

| Control | Default (production) | Purpose |
|---|---|---|
| `bookingMode` | `DISABLED` | `DISABLED` → `PILOT` (allow-listed cohort) → `PUBLIC` |
| `costSharing.enabled` | `false` | Allow drivers to propose a contribution |
| `costSharing.maxPerKm` | per vehicle type, needs legal sign-off | Upper bound so contributions can't exceed running costs |
| `paymentsEnabled` | `false` | In-app collection; requires gateway and legal approval |
| `commissionEnabled` | `false` | Platform fee; requires an approved operating model |
| `bikePoolingEnabled` | `false` | Two-wheeler pooling, pending review |
| `requiredDriverDocuments` | per vehicle type | Driving licence, RC, insurance, PUC, … |

Rules that the system enforces regardless of configuration:

- A driver may never receive a contribution greater than the configured cap for the distance travelled.
- Only users with **approved** identity and vehicle verification can publish rides.
- No surge pricing, no dynamic pricing, no "fare" terminology anywhere in the UI. The copy is always "contribution" or "cost share".

## 5. Feature requirements

Priority: **P0** = launch-blocking, **P1** = launch, **P2** = after launch.

### 5.1 Accounts and profiles (P0)

- Phone number + OTP sign-in (India +91 first; E.164 throughout).
- Optional email, verified by link/OTP; used for receipts and account recovery.
- Access + refresh tokens; refresh rotation with reuse detection; per-device session list with remote logout.
- Profile: name, photo, phone, email, preferred language (English, Malayalam at launch), optional gender and same-gender ride preference, emergency contacts, saved locations (Home, Office, College, Other).
- Visible trust signals: verification badges, rating, reliability score, member since, completed trips.
- Account deletion: self-service, 30-day grace period, then anonymisation. Records with a legal retention requirement (safety incidents, audit) are kept and pseudonymised.

### 5.2 Driver capabilities (P0)

1. Register vehicles (car or bike): make, model, colour, registration number, seats.
2. Submit identity documents and vehicle documents. The required documents are configured per city and vehicle type: driving licence, RC, insurance, PUC, and others.
3. Verification states: `PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`, `SUSPENDED`. Expiry dates are tracked and reminders sent 30, 7 and 1 days before.
4. Publish a **one-off ride** or a **recurring ride** (days of week + date range), including the departure window, available seats, pickup flexibility (metres off route), maximum detour (minutes), and preferences (same-gender only, no smoking, music, AC).
5. Propose a contribution within the city's cost-sharing policy; the passenger sees it before requesting.
6. See matching passengers for a ride, then accept or reject requests (manually, or by auto-accepting verified users with a rating above a threshold).
7. Chat with confirmed passengers.
8. Trip control: mark arrived at a pickup, start the journey, mark each drop-off, complete; cancel with a reason (which triggers BackupMatch).
9. View ratings received and trip history.

### 5.3 Passenger capabilities (P0)

- Search: origin, destination, date, time, vehicle (car/bike/any), one-way or return.
- Results ranked by match score and showing the match reasons ("Similar route", "Pickup 250 m away", "Leaves 8:05", "Verified driver", "Return ride available").
- Ride detail: driver profile, vehicle, verification, ratings, route on the map, the proposed pickup and drop-off points, walking distance, and the contribution estimate with its breakdown.
- Request seats. Manage requests: pending, accepted, confirmed, cancelled.
- Chat with the driver once the request is accepted.
- Track a confirmed journey live (driver location only during the active journey).
- Rate the driver after completion. Trip history.
- Saved locations make search a one-tap operation.

### 5.4 Daily Commute (P0, core USP)

A user declares their regular commute once:

- Origin, destination (from saved locations), outbound time, return time, travel days, preferred vehicle, pickup flexibility, maximum detour, role (offering seats / looking for seats / either), and preferences.

TripMate then:

- Continuously matches the commute against other commutes and recurring ride offers, and **recommends recurring arrangements** ("Rahul drives Tripunithura → Infopark at 8:10 on Mon–Fri; 4 of your 5 days match").
- Lets the user book a whole week in one action. Each day is still its own booking, and each can be confirmed or declined individually.
- Shows a weekly commute board: for each day and direction, who is driving, who is riding, and the status.

### 5.5 Commute Groups (P1, core USP)

- Create a group around a corridor and schedule ("Aluva → Infopark 8 AM crew").
- Join by invite link, request membership, or be invited directly. The owner or an admin approves.
- View members, the weekly schedule (who drives which day), group chat, group ride history, and member ratings.
- Leave the group; the owner or an admin can remove members, and the removed member is notified.
- Privacy: members see first name, photo, rating, and the area-level origin ("Aluva"), never exact addresses.

### 5.6 ReturnRide (P0, core USP)

- Search the outbound and return legs together, as one commute plan.
- Each leg is matched, booked and tracked **independently**.
- The plan status is derived from its legs: `Not booked`, `Outbound confirmed · Return pending`, `Return confirmed · Outbound pending`, `Both confirmed`. **A plan is never shown as complete unless both legs are confirmed.**
- If the return leg has no match, suggest alternatives: a wider time window, a nearby drop point, bike instead of car, or a group member who drives back. The user can also create a standing return request so they're notified when a match appears.
- When either leg changes (cancelled, time moved), notify the user and re-match that leg.

### 5.7 BackupMatch (P0, core USP)

When a driver cancels a trip that has confirmed passengers:

1. Each affected passenger gets a BackupMatch case.
2. The engine searches alternative trips: route compatibility, time compatibility, free seats, additional detour for the new driver, and reliability.
3. The ranked alternatives are presented in-app and by push notification.
4. The passenger explicitly accepts one (which sends a request to that driver) or dismisses them all.
5. **Never silently transfer a passenger.** Never promise a replacement: if there are no alternatives, say so clearly and offer a standing request.
6. Every cancellation, alternative offered and decision is written to an audit trail.

### 5.8 Matching engine (P0)

The engine looks at origin proximity, destination proximity, route overlap, departure time and flexibility, pickup and drop-off detour, vehicle preference, seats, reliability, and user preferences.

Default weights (configurable per city):

| Factor | Weight |
|---|---|
| Route similarity | 35% |
| Time compatibility | 25% |
| Detour | 20% |
| Pickup convenience | 10% |
| Reliability | 10% |

- The score is normalised to 0–100, and the reasons are human-readable.
- Hard constraints are filters, not scores: enough seats, the vehicle type allowed in the city, gender preference, users who have blocked each other, and verification.
- PostGIS does candidate pre-filtering. Road routing (Google Directions/Routes) runs only for the top candidates, and its results are cached.

### 5.9 Trust and safety (P0)

- Phone verification, identity verification, driver and vehicle verification.
- Two-way ratings after every completed trip. Reliability score: completion rate, late cancellations, no-shows.
- Report a user, block a user, report an incident (in or after a trip).
- Emergency contacts, live trip sharing by secure expiring link, trip status updates to contacts.
- **SOS:** one-tap access to call 112 (the national emergency number, using the phone's dialler), call or SMS emergency contacts with the trip details, and record an incident for the TripMate safety team. TripMate **does not claim to dispatch emergency services.**
- Location is collected only with permission, only during active journeys, and only shown to that journey's participants and authorised share links. Location history is retained for a limited period (default 30 days), then purged.
- Suspicious-activity monitoring: many cancellations, many accounts per device, document reuse, unusual report volumes → admin review queue.

### 5.10 Notifications (P0)

Notifications cover: ride requests, confirmations and rejections, driver arrival, trip reminders, journey start and completion, cancellations, alternatives available, return-leg changes, group membership, and verification updates.

- Channels: push (FCM), in-app inbox, email, and SMS where required (OTP, SOS).
- Users control the non-critical categories. Safety and transactional messages always go out.

### 5.11 Admin dashboard (P0 for verification/safety, P1 for the rest)

The dashboard has these modules:

- Overview.
- Users, drivers and passengers.
- Identity and vehicle verification queues.
- Rides and bookings.
- Commute groups.
- Route analytics.
- Safety incidents, reports and disputes.
- Notifications.
- Subscriptions; payments (shown as disabled until payments are enabled).
- Cities, service areas, regulatory settings.
- Audit logs and system settings.

Access is role-based with city scoping, and every sensitive action is audited.

### 5.12 Public website (P1)

The website has a landing page, how it works, safety, FAQs, contact, legal pages (terms, privacy, community guidelines, cost-sharing policy), and app download links (shown only once the store listings exist).

## 6. Success metrics

| Metric | Definition | Launch target (pilot) |
|---|---|---|
| Match rate | Searches with ≥1 result scoring ≥ 60 | 40% on top 5 corridors |
| Booking conversion | Requests ÷ searches with results | 15% |
| Commute retention | Users with a Daily Commute active 4 weeks after creating it | 35% |
| Two-way coverage | ReturnRide plans with both legs confirmed | 50% |
| BackupMatch recovery | Driver cancellations where a passenger accepted an alternative | 30% |
| Reliability | Completed ÷ confirmed bookings | > 90% |
| Safety | Incidents per 1,000 trips; median time to first response | Tracked, < 15 min |

## 7. Release scope (v1 "Kochi pilot")

P0 features above, in pilot mode (`bookingMode = PILOT`) for an allow-listed cohort (one or two IT parks and one college), cost sharing enabled only after legal sign-off, and payments disabled.

## 8. Open questions

1. Legal: Are two-wheeler pillion pools permitted for cost-sharing in Kerala? Until this is confirmed, `bikePoolingEnabled` stays false in production.
2. Legal: What is the cost-sharing cap methodology (fuel cost per km by vehicle class)?
3. Identity verification: DigiLocker integration, or manual review for the pilot?
4. SMS provider and DLT template registration.
5. Insurance: Do riders need any additional cover communicated in-app?

## 9. Monetisation (future, disabled)

Possible models: a commuter subscription (TripMate Plus: priority BackupMatch, multiple saved commutes), corporate partnerships (employer-sponsored commute programmes), and a platform fee on contributions. None are enabled. The `subscriptions`, `transactions` and `payments` modules exist as data models and admin views behind feature flags, so they can be activated after legal approval without restructuring.
