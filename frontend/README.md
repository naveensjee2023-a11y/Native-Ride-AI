# NativeRide MVP

NativeRide is a React, TypeScript, Tailwind CSS and Vite frontend with an Express API backed by SQLite. The API supports passenger and driver accounts, server-side sessions, trip ownership checks, and passenger-owned bookings.

> **Not approved for real passenger transport or public production launch.** This is an MVP. Passing the checks below does not establish legal compliance, passenger safety, insurance coverage, accessibility conformance, or production-grade operations. Complete the launch checklist before accepting real users or trips.

## Requirements

- Node.js 22 or newer
- npm

## Local development

Open PowerShell in `frontend`:

```powershell
Set-Location 'C:\path\to\native ride\frontend'
```

Install the exact dependencies recorded by the lockfile and create a private local environment file:

```powershell
npm ci
Copy-Item .env.example .env
```

Create a random session secret and write it to `.env` without printing the secret:

```powershell
node -e 'const fs=require("node:fs"); const p=".env"; const secret=require("node:crypto").randomBytes(48).toString("base64url"); const contents=fs.readFileSync(p,"utf8").replace(/^SESSION_SECRET=.*$/m,"SESSION_SECRET="+secret); fs.writeFileSync(p,contents); console.log("SESSION_SECRET saved.");'
```

Do not commit or share `.env`. The API refuses to start without a `SESSION_SECRET` of at least 32 bytes.

In the first PowerShell window, start the API:

npm run dev:api
```

In a second PowerShell window, go to the same `frontend` directory and start Vite:

```powershell
Set-Location 'C:\path\to\native ride\frontend'
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). Vite forwards `/api` requests to `http://127.0.0.1:3000`. Stop either process with `Ctrl+C`.

## Exact local verification commands

Run each command from `frontend`:

```powershell
npm test
```

Runs the automated API and matching tests, including account creation/login, trip creation and search, booking and cancellation, access restrictions, invalid requests, competing last-seat bookings, and SQLite backup recovery.

```powershell
npm run build
```

Type-checks the TypeScript app and creates the production frontend in `dist`. The current build emits a warning that the main JavaScript bundle is larger than 500 kB; this is not a failed build.

```powershell
npm run lint
```

Runs Oxlint. Existing warnings are reported; the command currently exits successfully.

```powershell
Invoke-WebRequest -Uri 'http://127.0.0.1:3000/api/health' -UseBasicParsing
Invoke-WebRequest -Uri 'http://localhost:5173/' -UseBasicParsing
```

With both development servers running, requests the API health endpoint and frontend page. A healthy API responds with `{"status":"ok","database":"ok"}`; the frontend responds with HTTP 200.

## Environment variables

`.env.example` lists every environment variable read by the application. Copy it to `.env` for local work. Use your hosting provider's secret manager for deployed values rather than committing `.env`.

| Variable | Required | Meaning |
| --- | --- | --- |
| `HOST` | No | API listen address; defaults to `127.0.0.1`. Bind to a private interface behind a reverse proxy. |
| `PORT` | No | API listen port; defaults to `3000`; must be between 1 and 65535. |
| `DATABASE_PATH` | No | SQLite file path; defaults to `./data/nativeride.sqlite`, relative to the API process working directory. |
| `SESSION_SECRET` | Yes | Unique random secret of at least 32 bytes. Generate a different value for each environment. |
| `ADMIN_EMAILS` | No | Comma-separated emails of existing accounts allowed to administer reports and trip status. Empty means no admin access. |
| `NODE_ENV` | No | Set to `production` in deployment. Production disables sample data and enables secure session cookies. |
| `TRUST_PROXY` | No | Set to `1` only when exactly one trusted reverse proxy controls forwarded headers; otherwise leave `0`. |

Registration does not create administrator accounts. Configure `ADMIN_EMAILS` only after the intended admin account exists, then restart the API.

## Database setup, persistence, backup, and recovery

The API initializes the schema in `server/schema.sql` and applies its additive compatibility updates when `createDatabase()` opens the file. It creates the parent directory if needed, enables SQLite foreign keys and WAL journaling, and stores sessions in the same database. Development/test mode seeds clearly marked demo accounts and trips; production mode does not. Keep the database on a persistent local volume with read/write access for the API process. Do not put a SQLite database on a network filesystem or share it among horizontally scaled API instances.

To make an online backup while the API is running, run this from `frontend` with `.env` present:

```powershell
node --import dotenv/config --input-type=module -e 'import Database from "better-sqlite3"; const db=new Database(process.env.DATABASE_PATH || "./data/nativeride.sqlite"); try { await db.backup("./data/nativeride-backup.sqlite"); console.log("Backup saved."); } finally { db.close(); }'
```

The backup path must be on durable storage with appropriate access controls. Protect backups like production data and define encryption, retention, and off-site storage policies. To restore the default database from that backup, first stop the API and then run:

```powershell
Copy-Item .\data\nativeride-backup.sqlite .\data\nativeride.sqlite -Force
```

If `DATABASE_PATH` is customized, use that same path as the restore destination. Start the API and check `/api/health`. The automated suite verifies a newly registered production-style account can be restored from a SQLite backup and authenticated. This does **not** verify a scheduled backup job, disaster-recovery objectives, backup encryption, or a real deployment's storage.

## Deployment instructions (not a deployment approval)

1. Complete the legal, transport, insurance, privacy, safety, security, and operations checklist below. Do not accept real trip listings or bookings before approval.
2. Build the frontend with `npm ci` and `npm run build`; publish `dist` through a static web server that supports SPA route fallback to `index.html`.
3. Run the API with `npm start`, `NODE_ENV=production`, a unique `SESSION_SECRET` from a secret manager, and `DATABASE_PATH` on a persistent writable local disk. Keep `ADMIN_EMAILS` empty unless named administrators are approved.
4. Serve the frontend and `/api` under the **same HTTPS origin** using a reverse proxy. Proxy `/api` to the API process. Set `HOST=127.0.0.1` when proxy and API share a host. Set `TRUST_PROXY=1` only if there is exactly one trusted proxy; otherwise the secure cookie and request-origin checks may not see the correct HTTPS request.
5. Run a single API instance for SQLite. Configure the process manager to restart on failure and shut down cleanly. Do not deploy multiple writers against one SQLite file.
6. Verify the deployed health endpoint, registration/login, a non-production test trip/booking, logs, persistent storage, backups, and a tested restore before opening access. Use synthetic accounts and remove them afterward.

No provider-specific deployment has been tested or performed. A production frontend hosting service, reverse proxy/TLS configuration, persistent disk, secrets management, backup schedule, uptime monitoring, alerting, and incident-response process still need to be selected and validated.

## Integrations and credentials

The current code has no payment processor, map/geocoding provider, SMS, email delivery, push notifications, identity verification, analytics, or external routing integration; there are no credentials to obtain for those features. Authentication/session signing and optional admin allowlisting are configured through `SESSION_SECRET` and `ADMIN_EMAILS`. Do not imply that in-app notifications deliver email/SMS or that matching uses maps/GPS.

## Production-readiness review

| Area | Evidence and status |
| --- | --- |
| Startup | Development API and Vite startup were exercised; production frontend build passed. Production hosting/reverse-proxy startup has not been tested. |
| Database | Schema initialization, SQLite persistence, and backup restore are covered by automated tests. A managed backup schedule and deployed recovery drill are not configured. |
| Main user flows | Automated API tests cover passenger/driver registration, login/logout, trip create/search, bookings/cancellation, validation, authorization, and concurrent reservations for the last seat. A full browser-driven journey is not included in the automated suite. |
| Concurrency | An automated race test confirms only one of two competing requests can reserve the final seat in the in-memory test database. Production load and multi-process operation are not established. |
| Privacy and authorization | Automated tests cover ownership restrictions and private profile responses. No independent privacy assessment or penetration test has been performed. |
| Invalid input and errors | Automated tests cover malformed JSON, invalid IDs and fields, missing routes, and expected API errors. |
| Mobile layout | A browser smoke check at phone-sized widths found no horizontal overflow on home, trip search, account, and trip creation, and the navigation menu toggled its expanded state. This is not a device/browser matrix. |
| Accessibility | Some semantic labels, landmarks, and keyboard focus styles are present. No complete screen-reader, keyboard-only, contrast, or WCAG conformance audit has been performed. |
| API security | Session cookies, origin checks, ownership checks, payload validation, and SQLite transactions are implemented and partially tested. Login/registration rate limiting, account recovery, email verification, automated abuse controls, and independent security testing remain outstanding. |
| Configuration | `.env.example` covers all app-read environment variables. Secrets must be generated and managed per environment. |
| Logging/monitoring | Startup and unhandled API errors are logged to the process console; `/api/health` checks the database. Structured logs, audit trails, external monitoring, alerting, and operational dashboards are not configured. |
| Release status | **Not production-ready for real passenger transport.** This review is a software engineering check, not a legal, safety, insurance, privacy, or accessibility certification. |

## Required checks before a real launch

Obtain qualified advice for every country/state/city where service will operate. This list is a planning checklist, not legal advice or proof that any requirement has been met.

- **Legal and transport:** Determine whether the service is a carpool, ride-hailing, marketplace, or transport aggregator under local law; confirm licensing, permits, driver eligibility, vehicle registration/inspection, tax, fare or expense-sharing rules, consumer disclosures, cancellation/refund rules, accessibility obligations, and recordkeeping with the relevant authorities and counsel.
- **Insurance:** Have a qualified broker and counsel confirm in writing that commercial/platform activity, drivers, passengers, vehicles, bodily injury, property damage, and claims handling are covered in each operating jurisdiction. Verify that personal policies permit the intended use.
- **Privacy and data protection:** Map personal data and purpose/retention; publish reviewed privacy notices and terms; define consent, access/correction/deletion, complaint handling, breach response, retention, processor contracts, data residency/cross-border transfers, and children's data restrictions as applicable. Assess privacy-law obligations (including India's DPDP framework where applicable) with local counsel.
- **Safety and trust:** Establish lawful identity/driver/vehicle verification, incident escalation, emergency support, complaint moderation, passenger/driver conduct rules, fraud prevention, and a staffed response plan. Decide what checks are legally permitted and how adverse outcomes and appeals are handled.
- **Security and operations:** Add and test authentication rate limits, account recovery and verification, security headers, secret rotation, dependency/vulnerability monitoring, least-privilege access, encrypted and access-controlled backups, restore drills, retention/deletion, centralized redacted logs, monitoring/alerts, incident response, and capacity/load testing. Complete an independent security assessment before public launch.
- **Accessibility and usability:** Conduct keyboard-only, screen-reader, zoom/reflow, color contrast, and mobile browser/device testing against the applicable accessibility standard, then fix and retest findings.
- **Go-live approval:** Document owners, evidence, and sign-off for every applicable regulatory, insurance, privacy, safety, security, accessibility, and operational item. Keep the service unavailable for real passenger transport until required approvals are complete.

```powershell
npm run build
npm test
npm run lint
```

## Authentication API

Registration and login set an HTTP-only session cookie. Requests made by the browser to the same origin send that cookie automatically.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/auth/register/passenger` | Public; creates and signs in a passenger |
| POST | `/api/auth/register/driver` | Public; creates a driver profile and vehicle, then signs in |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Public; invalidates the current session |
| GET | `/api/auth/me` | Signed in |
| GET | `/api/users/me` | Signed in; returns the user profile and, for drivers, vehicle details |
| GET | `/api/users/me/trips` | Driver |
| GET | `/api/users/me/bookings` | Passenger |

Passenger registration accepts `display_name`, `email`, `password`, and optional `phone`. Driver registration accepts those fields plus optional `bio` and required `make`, `model`, `color`, `registration_number`, and `passenger_seats`. Passwords must be 8–128 characters and contain letters and numbers.

Login accepts an email and password. Invalid credentials use the same `401` message regardless of whether the email exists. Invalid fields return `400`, and duplicate email or vehicle registration returns `409`.

## Trips and bookings API

All IDs are UUIDs. Lists are capped at 100 records.

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/health` | Public |
| GET | `/api/trips` or `/api/trips/` | Public; lists open trips with available seats |
| GET | `/api/trips?origin=Chennai&destination=Madurai&date=YYYY-MM-DD&seats=1` | Public; filters are optional |
| GET | `/api/trips/:tripId` | Public |
| POST | `/api/trips` | Driver; creates a trip for the signed-in driver |
| PATCH | `/api/trips/:tripId` | Owning driver only |
| PATCH | `/api/trips/:tripId/status` | Owning driver; completes or cancels an open trip |
| POST | `/api/trips/:tripId/reports` | Signed-in user; submits a trip report |
| POST | `/api/bookings` | Passenger; reserves seats for the signed-in passenger |
| GET | `/api/bookings/:bookingId` | Booking passenger or the driver who owns the trip |
| GET | `/api/users/:userId/bookings` | Signed-in user may read only their own bookings |
| PATCH | `/api/bookings/:bookingId/cancel` | Booking passenger only |
| POST | `/api/bookings/:bookingId/reviews` | Passenger who owns a completed, confirmed booking |
| GET | `/api/notifications` | Signed-in user; own notifications only |
| PATCH | `/api/notifications/:notificationId/read` | Notification recipient only |
| GET | `/api/admin/dashboard` | Email allowlisted in `ADMIN_EMAILS` |
| PATCH | `/api/admin/reports/:reportId` | Email allowlisted in `ADMIN_EMAILS` |
| PATCH | `/api/admin/trips/:tripId/status` | Email allowlisted in `ADMIN_EMAILS` |

Trip creation takes `origin`, `destination`, `departure_at`, `total_seats`, `fuel_cost`, `toll_cost`, and `parking_cost`, with optional `festival` (`pongal` or `diwali`) and ordered `stops`. Do not send a `driver_id`; ownership comes from the authenticated session.

```json
{
  "origin": "Chennai",
  "destination": "Salem",
  "departure_at": "2030-05-18T08:00:00Z",
  "total_seats": 3,
  "fuel_cost": 900,
  "toll_cost": 120,
  "parking_cost": 30,
  "festival": "pongal",
  "stops": [
    { "location": "Vellore", "estimated_arrival_at": "2030-05-18T10:00:00Z" }
  ]
}
```

Booking creation takes a trip ID and seat count, with optional `pickup_location` and `dropoff_location` chosen from the ordered route. The server uses the signed-in passenger ID; a client cannot choose a different passenger.

```json
{
  "trip_id": "00000000-0000-4000-8000-000000000031",
  "seats": 1
}
```

### Matching, preferences, festivals, and shared-cost estimates

`GET /api/trips/matches` accepts passenger `origin` and `destination`, optional `pickup` and `dropoff` preferred route locations, an optional `departure_at`, `tolerance_minutes` (0–1440; defaults to 120), `date`, `seats`, and `festival` (`pongal` or `diwali`). The app checks each trip's ordered route `[origin, stop 1, ..., destination]`, matches pickup before drop-off using Unicode-normalized, case-insensitive location equality, and only keeps trips whose route contains that ordered segment. When a departure time is supplied, trips outside the requested minute tolerance are excluded. Results are ranked by closest departure time, then longest matched segment. This is a deterministic, rule-based match—not machine learning, map routing, or GPS.

Drivers explicitly tag a trip as Pongal or Diwali; the tag is not inferred from calendar dates. Booking pickup/drop-off selections must be ordered locations on that trip's published route.

New trip estimates use only driver-entered fuel, toll, and parking amounts. The total is divided evenly across the offered passenger seats and rounded to paise. Driver wages, markup, payment fees, and live price feeds are excluded. Older trips keep their saved estimate and are labeled as legacy because their expense breakdown was not captured.

### Trip status, notifications, reviews, and reports

Drivers can mark their own open trips completed after departure or cancel them; confirmed passenger bookings are then notified and canceled when applicable. Passengers can cancel only their own bookings. Booking/cancellation and trip-status notices are stored in-app and readable only by their recipient.

Passengers with a confirmed booking can review the driver after the trip is marked completed. Ratings are 1–5, comments are optional, and each booking can receive one review. Trip reports/complaints are available to signed-in users. Only emails in `ADMIN_EMAILS` may use `/api/admin/dashboard` or change report/trip listing status.

The interface includes English and Tamil language selection for the shared navigation and primary search, account, booking, trip-creation, and moderation labels. Some explanatory, validation, and status copy remains in English.

In development, the seeded demo accounts use `DemoPass!123`:

- Driver: `driver@sample.invalid`
- Passenger: `passenger-one@sample.invalid`
- Second passenger: `passenger-two@sample.invalid`

These are local-only sample records, not real accounts. Demo records are not seeded in production.

## Security decisions and limits

- Passwords are hashed with bcrypt (12 rounds); plaintext passwords are never stored or returned.
- Sessions are stored in SQLite, not Express's development-only in-memory store. Session IDs are hashed before they are stored.
- The session secret must be supplied through `SESSION_SECRET`; the server has no insecure fallback. Generate a different random secret for each environment.
- Login and registration rotate the session ID to prevent session fixation. Logout destroys the server-side session.
- Cookies are HTTP-only, same-site, expire after eight hours, and are marked `Secure` in production. Production uses a `__Host-` cookie name, which requires HTTPS. If the app is behind one trusted reverse proxy, set `TRUST_PROXY=1`; do not enable that setting unless the proxy is controlled by you.
- Unsafe API requests with an `Origin` header must match the request host and protocol, helping protect cookie-authenticated actions against cross-site request forgery.
- The server derives passenger and driver IDs from the session and checks the owner on booking and trip reads/changes. A passenger cannot cancel another passenger's booking, and a driver cannot modify another driver's trip.
- When opening an older database, records without a password hash are not assigned a shared default password; they cannot sign in until a proper account-recovery process is provided.
- Administrator access is configured only by the private `ADMIN_EMAILS` deployment allowlist; it is not a public registration role.
- Reviews and reports show display names only where needed; phone numbers and email addresses are not returned in trip results, reviews, reports, or the dashboard.

This is still an MVP. Before exposing it publicly, deploy only over HTTPS and add operational protections such as login rate limiting, account recovery, monitoring, and backups. The development demo accounts must never be used for real users.

## SQLite schema

`server/schema.sql` initializes these tables and their constraints:

- `users`
- `driver_profiles`
- `vehicles`
- `trips`
- `trip_stops`
- `bookings`
- `notifications`
- `reviews`
- `trip_reports`

The API also initializes its private `sessions` table. Trip and user records used for local demonstrations have `is_sample = 1`. Sample emails use the reserved `.invalid` domain and the sample vehicle registration is explicitly not real.

## Safe seat reservations

Booking reservation runs in a SQLite `BEGIN IMMEDIATE` transaction. SQLite acquires the write lock before the application checks the trip and available seats; competing writers wait (up to the configured busy timeout), then re-check the committed seat count. The reservation also uses a conditional update (`available_seats >= requested seats`) before inserting the booking. Both the seat decrement and booking insert commit together or roll back together. Thus, if two requests race for the final seat, only one can decrement the count and create a booking; the other receives `409 Conflict`. A partial unique index independently prevents more than one active booking for the same passenger and trip.

Cancellation and trip seat-count changes are also transactional. Cancellation restores seats up to the offered limit, and trip edits cannot reduce capacity below already-booked seats or exceed the registered vehicle capacity.
