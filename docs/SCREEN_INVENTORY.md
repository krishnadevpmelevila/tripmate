# TripMate — Screen Inventory

Every screen lists its route, purpose, key components, required states, and delivery phase. Every screen must implement the **loading**, **empty** and **error** states from the design system ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)). No screen ships with non-functional controls.

Legend:

- **Ph**: delivery phase (see [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)).
- **★**: has a high-fidelity design in [`design/screens.html`](design/screens.html).
- **✅**: built.

## A. Mobile application (`apps/mobile/src/app`)

### A1. Onboarding and authentication — `(auth)` group

| ID | Route | Screen | Key content & actions | Ph |
|---|---|---|---|---|
| M-A1 ★ ✅ | `/(auth)/welcome` | Welcome | Brand, value props (3), "Continue with phone" | 2 |
| M-A2 ★ ✅ | `/(auth)/phone` | Phone entry | +91 prefix, number input, terms consent text, send OTP | 2 |
| M-A3 ✅ | `/(auth)/otp` | OTP verification | 6-digit input, auto-read (Android SMS Retriever), resend countdown, wrong-code/too-many-attempts states | 2 |
| M-A4 ✅ | `/(auth)/profile-setup` | Profile setup | Name, photo (optional), email (optional), language | 2 |
| M-A5 ✅ | `/(auth)/role` | How will you use TripMate? | Find rides / Offer rides / Both — changeable later | 2 |
| M-A6 | `/(auth)/places` | Add Home & Work | Saved-location quick setup (skippable). Moved to Phase 3: needs place search (API for saved places is built) | 3 |
| M-A7 ✅ | `/(auth)/permissions` | Location permission primer | Rationale before the OS prompt; works without permission. Moved to Phase 3 with the map | 3 |

### A2. Main tabs — `(tabs)` group

| ID | Route | Screen | Key content & actions | Ph |
|---|---|---|---|---|
| M-T1 ★ ✅ | `/(tabs)/` | Home (map-first) | Full-bleed map, "Where to?" search card, saved-place chips, next-trip card, Daily Commute strip; driver mode shows "Offer a ride" and today's passengers | 3 |
| M-T2 ★ | `/(tabs)/commute` | Daily Commute | Weekly board (Mon–Fri × out/return) with per-leg status, recommendations, groups list | 4 |
| M-T3 ✅ | `/(tabs)/trips` | My trips | Segmented: Upcoming / Requests / Past; bookings and offered rides | 3 |
| M-T4 | `/(tabs)/inbox` | Inbox | Segmented: Messages / Notifications | 3 / 5 |
| M-T5 ✅ | `/(tabs)/profile` | Profile | Avatar, trust badges, rating, reliability, menu to settings, vehicles, verification, safety | 2 |

### A3. Search and booking (passenger)

| ID | Route | Screen | Key content & actions | Ph |
|---|---|---|---|---|
| M-S1 ✅ | `/search` | Search composer | Origin/destination with place autocomplete, saved places, date, time, vehicle (Car/Bike/Any), one-way/return toggle | 3 |
| M-S2 ★ ✅ | `/search/results` | Results | Map with route overlays + bottom sheet list of match cards (score, reasons, time, contribution, driver trust); filters | 3 |
| M-S3 ★ ✅ | `/ride/[tripId]` | Ride detail | Route map with pickup/drop pins & walk distance, driver card, vehicle, verification, preferences, contribution breakdown, "Request seat" | 3 |
| M-S4 | `/ride/[tripId]/request` | Request seat | Seats, pickup point picker (along route), message to driver, contribution confirmation | 3 |
| M-S5 ✅ | `/booking/[bookingId]` | Booking detail | Status timeline (booking_events), chat entry, cancel with reason, ReturnRide sibling leg | 3 |
| M-S6 ★ | `/return/plan` | ReturnRide planner | Two-leg composer + results per leg; derived plan status; alternatives when a leg has no match | 4 |
| M-S7 | `/return/[planId]` | Commute plan detail | Leg cards with independent status; never "complete" unless both legs are confirmed | 4 |

### A4. Driver

| ID | Route | Screen | Key content & actions | Ph |
|---|---|---|---|---|
| M-D1 ✅ | `/offer/new` | Offer a ride — route | Origin, destination, route alternative picker (map) | 3 |
| M-D2 ✅ | `/offer/new/schedule` | Schedule | One-off date/time or recurring (days, date range), departure window | 3 |
| M-D3 ✅ | `/offer/new/seats` | Seats & preferences | Vehicle, seats, pickup flexibility, max detour, preferences, auto-accept rules | 3 |
| M-D4 ✅ | `/offer/new/contribution` | Contribution | Policy-capped suggested contribution with breakdown; editable within cap | 3 |
| M-D5 ✅ | `/offer/new/review` | Review & publish | Summary, publish | 3 |
| M-D6 ✅ | `/offer/[offerId]` | Offer management | Upcoming occurrences, edit/pause recurring, matched passengers | 3 |
| M-D7 ✅ | `/trip/[tripId]/requests` | Requests for a trip | Passenger cards with match info; accept/reject; seat counter | 3 |
| M-D8 ★ ✅ | `/trip/[tripId]/drive` | Active trip (driver) | Map, ordered stops, "Arrived" / "Picked up" / "Dropped", start/complete, SOS | 3 |
| M-D9 | `/trip/[tripId]/cancel` | Cancel trip | Reason picker, impact warning (n passengers, BackupMatch will run) | 3 |

### A5. Live trip (passenger)

| ID | Route | Screen | Key content & actions | Ph |
|---|---|---|---|---|
| M-L1 ✅ | `/trip/[tripId]/live` | Live trip | Driver location (active journey only), ETA, driver/vehicle card, share trip, SOS | 3 |
| M-L2 ✅ | `/trip/[tripId]/rate` | Rate trip | Stars, tags, optional comment, report link | 3 |

### A6. Daily Commute, Groups, BackupMatch

| ID | Route | Screen | Key content & actions | Ph |
|---|---|---|---|---|
| M-C1 | `/commute/setup` | Set up Daily Commute | Origin/destination, out/return times, days, vehicle, flexibility, detour, role | 4 |
| M-C2 | `/commute/recommendations` | Recommended arrangements | Recurring matches with day coverage ("4 of 5 days"), book week | 4 |
| M-C3 | `/groups/new` | Create group | Name, corridor, schedule, visibility (invite-only / discoverable) | 4 |
| M-C4 | `/groups/[groupId]` | Group home | Members, weekly driver schedule, upcoming group rides, chat entry | 4 |
| M-C5 | `/groups/[groupId]/members` | Members | Roles, approve requests, remove (authorised), invite link | 4 |
| M-C6 | `/groups/discover` | Discover groups | Groups matching your commute, request to join | 4 |
| M-B1 ★ | `/backup/[caseId]` | BackupMatch alternatives | Cancellation notice, ranked alternatives with added detour/time, accept one (sends request) or dismiss; honest "no alternatives" state | 4 |

### A7. Chat

| ID | Route | Screen | Ph |
|---|---|---|---|
| M-M1 ✅ | `/chat/[conversationId]` | Conversation (1:1 trip or group) — quick replies ("I'm at the pickup"), no phone numbers exposed | 3 |

### A8. Profile, vehicles, verification, settings

| ID | Route | Screen | Ph |
|---|---|---|---|
| M-P1 ✅ | `/profile/edit` | Edit profile | 2 |
| M-P2 ✅ | `/profile/places` | Saved locations (list, add, edit, delete). Moved to Phase 3 (needs place search) | 3 |
| M-P3 ✅ | `/profile/emergency` | Emergency contacts | 2 |
| M-P4 ✅ | `/vehicles` | My vehicles | 2 |
| M-P5 ✅ | `/vehicles/new` | Add vehicle (car/bike, details, seats) | 2 |
| M-P6 ✅ | `/verification` | Verification centre: identity + per-vehicle document checklist with status | 2 |
| M-P7 ✅ | `/verification/upload/[type]` | Document capture/upload (camera or file), expiry date | 2 |
| M-P8 | `/user/[userId]` | Public profile (trust info only, no contact details) | 3 |
| M-P9 ✅ | `/settings` | Settings index | 2 |
| M-P10 | `/settings/notifications` | Notification preferences | 5 |
| M-P11 ✅ | `/settings/sessions` | Devices & sessions, sign out others | 2 |
| M-P12 ✅ | `/settings/privacy` | Privacy, blocked users, data export, delete account | 2 |
| M-P13 ✅ | `/settings/delete-account` | Delete account with grace-period explanation | 2 |

### A9. Safety

| ID | Route | Screen | Ph |
|---|---|---|---|
| M-X1 ★ | `/safety/sos` | SOS: call 112 (device dialler), alert emergency contacts, share live trip, record incident — no false claims of dispatch | 5 |
| M-X2 | `/safety/report` | Report user / incident | 5 |
| M-X3 | `/safety/share/[tripId]` | Share trip link management | 5 |
| M-X4 | `/safety/centre` | Safety centre: tips, emergency contacts, past reports | 5 |

Phase 3 notes:

- The offer flow M-D1…D5 is one four-step screen (`/offer/new`).
- Live trip (M-L1) is part of the booking screen while the trip runs.
- Driver requests (M-D7) and the active trip (M-D8) share the driver trip screen (`/drive/[tripId]`).
- The location primer (M-A7) is a sheet shown before the system prompt, not a route.
- The Inbox tab (M-T4) arrives with notifications (Phase 5); chat opens from each booking.

Phase 2 notes:

- Until ride search ships, M-T5 (account home) is the signed-in landing screen, at `/(app)/`.
- Phase 2 also added screens for the recovery email (`/settings/email`), blocked members (`/settings/blocked`) and vehicle detail (`/vehicles/[id]`).

### A10. System

| ID | Route | Screen | Ph |
|---|---|---|---|
| M-Z1 ✅ | `+not-found` | Not found | 1 |
| M-Z2 ✅ | `/dev/design-system` | Design-system gallery (development builds only) | 1 |
| M-Z3 | (global) | Offline banner, forced-update, maintenance | 6 |

## B. Admin dashboard (`apps/admin`)

| ID | Route | Module | Ph |
|---|---|---|---|
| A-0 | `/login`, `/login/mfa` | Admin sign-in + TOTP | 5 |
| A-1 | `/` | Overview metrics (users, active drivers, verified drivers, daily bookings, completions, cancellation rate, match success, popular routes, groups, safety reports) | 5 |
| A-2 | `/users`, `/users/[id]` | User management (all), with driver/passenger filters | 5 |
| A-3 | `/drivers` | Driver management | 5 |
| A-4 | `/passengers` | Passenger management | 5 |
| A-5 | `/verification/identity` | Identity verification queue + review (signed URL viewer) | 5 |
| A-6 | `/verification/vehicles` | Vehicle document queue + review | 5 |
| A-7 | `/rides`, `/rides/[id]` | Ride offers & trips | 5 |
| A-8 | `/bookings`, `/bookings/[id]` | Bookings with event timeline | 5 |
| A-9 | `/groups` | Commute groups | 5 |
| A-10 | `/analytics/routes` | Route analytics (corridor heatmap, demand vs supply) | 5 |
| A-11 | `/safety/incidents` | Safety incidents & SOS events | 5 |
| A-12 | `/safety/reports` | User reports | 5 |
| A-13 | `/disputes` | Disputes | 5 |
| A-14 | `/notifications` | Notification templates & delivery logs | 5 |
| A-15 | `/subscriptions` | Subscriptions (flagged) | 5 |
| A-16 | `/payments` | Payments — shows "Disabled by regulatory policy" until enabled | 5 |
| A-17 | `/cities` | City management | 5 |
| A-18 | `/cities/[id]/areas` | Service area editor (polygon map) | 5 |
| A-19 | `/audit` | Audit log search | 5 |
| A-20 | `/settings` | System settings, admin users & roles | 5 |
| A-S | `/status` | API/system status page (Phase 1 scaffold) | 1 |

## C. Public website (`apps/website`)

| ID | Route | Page | Ph |
|---|---|---|---|
| W-1 | `/` | Landing: hero, how it works, Daily Commute/ReturnRide/BackupMatch, safety, FAQ teaser | 1 (scaffold) → 5 |
| W-2 | `/how-it-works` | For passengers / for drivers | 5 |
| W-3 | `/safety` | Safety approach | 5 |
| W-4 | `/faq` | FAQs | 5 |
| W-5 | `/contact` | Contact form | 5 |
| W-6 | `/legal/terms`, `/legal/privacy`, `/legal/community-guidelines`, `/legal/cost-sharing` | Legal pages (counsel-provided text) | 5 |
| W-7 | Download links | Store badges are shown only when `NEXT_PUBLIC_APP_STORE_URL`/`PLAY_STORE_URL` are set | 6 |
