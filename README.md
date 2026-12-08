# Gridwatch — EV Charging Network Operations

> **"Keep the network moving."**

Gridwatch is a map-first electric vehicle charging infrastructure operations workspace built on Next.js, NestJS, TypeORM, and PostgreSQL. It connects geographic discovery directly to operational triage—allowing operators to inspect charging units on a live map, manage station availability, and track maintenance tickets from fault report to resolution.

Designed and built by **SiddSynth**.

---

## Screenshots

### Network Operations Map & Asset Inspector
![Gridwatch Network Map](docs/screenshots/01-network-map.png)

### Outage-to-Resolution Contextual Inspector (Demo Sandbox)
![Gridwatch Asset Inspector](docs/screenshots/02-asset-inspector.png)

### Infrastructure Assets & Grouped Charging Stations
![Gridwatch Assets and Stations](docs/screenshots/03-assets-stations.png)

### Maintenance Response Queue
![Gridwatch Maintenance Queue](docs/screenshots/04-maintenance-queue.png)

### Network Performance & Infrastructure Intelligence
![Gridwatch Performance Intelligence](docs/screenshots/05-performance-analytics.png)

### Operator Sign-In & Frictionless Demo Entry
![Gridwatch Operator Sign In](docs/screenshots/06-login-demo.png)

### Mobile Operations View
![Gridwatch Mobile Network](docs/screenshots/07-mobile-network.png)

---

## Architecture

```text
┌──────────────────────────────────────────────────────────┐
│  Gridwatch Frontend (ev-charger-dashboard)               │
│  Next.js 16 · React 19 · Tailwind CSS v4 · Leaflet       │
│  · Network Map + Supercluster + Contextual Inspector     │
│  · Assets Directory (Chargers & Physical Stations)       │
│  · Maintenance Response Queue                            │
│  · Infrastructure Performance Intelligence               │
│  · Session-Isolated Demo Sandbox (no shared DB writes)   │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTPS / REST + Bearer JWT
                            ▼
┌──────────────────────────────────────────────────────────┐
│  Gridwatch API (ev-charger-api)                          │
│  NestJS 11 · TypeORM · Node crypto (scrypt + HMAC-SHA256)│
│  · Public Reads: /chargers, /maintenance, /health        │
│  · Authenticated Ops: status updates & maintenance CRUD  │
│  · Admin-Only: /users management & status toggles        │
│  · Rate limiting, CORS allowlisting & payload caps       │
└───────────────────────────┬──────────────────────────────┘
                            │ PostgreSQL (pg)
                            ▼
┌──────────────────────────────────────────────────────────┐
│  PostgreSQL Database                                     │
│  Entities: chargers, maintenance_tickets, users          │
└──────────────────────────────────────────────────────────┘
```

---

## Core Capabilities

1. **Network — The Living Map (`/`)**
   - Renders registered charger coordinates from PostgreSQL via Leaflet and Supercluster spatial clustering over OpenStreetMap tiles (with Esri Light Gray fallback and an accessible List view fallback).
   - Validates coordinates (`[-90, 90]`, `[-180, 180]`, rejecting `0, 0` / `NaN`) without inventing markers.
   - Encodes charger status using both distinct geometric SVG pictograms and colour:
     - **Online**: Operational teal (`#007F73`) circle + check mark
     - **Offline**: Offline red (`#C74242`) octagon + cross
     - **Maintenance**: Maintenance ochre (`#AE7800`) triangle + alert bar
   - Filter by search query (station, city, operator, or `CH-` ID), normalized state, city, status, connector type, and operator, with **Fit to results** and **Reset**.
   - Selecting any marker opens the **Contextual Asset Inspector** (side panel on desktop, bottom sheet on mobile) to inspect specifications, open maintenance tickets, report a fault, resolve tickets, or update charger status.

2. **Assets — Infrastructure Directory (`/chargers`, `/stations`)**
   - **Individual Chargers** tab: searchable, multi-filterable, paginated directory with sortable columns, status updates, and **Map** jump links.
   - **Charging Stations** tab: groups chargers using a composite physical location key (`stationName + city + state + operator + rounded coordinates`) so distinct stations sharing a name are never merged. Displays total units, online/offline/maintenance counts, current online percentage, installed rated power (kW), and expandable charger lists.

3. **Maintenance — Response Queue (`/maintenance`)**
   - Task-oriented split view with **Open Queue** and **Resolved** tabs, priority/location/search filters, priority + age sorting, and a dedicated **Ticket Detail Panel**.
   - Opening a ticket transitions the charger to `Maintenance` (`POST /maintenance`). Resolving a ticket (`PUT /maintenance/:id/resolve`) closes the ticket without blindly flipping the charger online; operators confirm status changes separately.

4. **Performance — Network Intelligence (`/analytics`)**
   - Answers infrastructure questions from database records: state density, operator share, installed rated capacity distribution in **kW** (distinguished from energy delivered in kWh), connector inventory, point-in-time recorded availability, and unresolved ticket concentrations.
   - Clicking any state, operator, or connector filters the live Network map.

5. **Honest 5-Second Polling & Stale-Data Handling**
   - Uses an in-flight lock and `AbortController` to prevent overlapping polling requests.
   - Pauses polling when the browser tab is hidden and triggers a clean refresh on focus.
   - Updates the last-synced timestamp only after successful API responses; preserves cached state with a visible stale-connection banner on temporary failures.

6. **Demo Sandbox vs. Authenticated Operations**
   - Unauthenticated visitors enter the Network workspace immediately in **Demo Sandbox** mode backed by real `GET` database reads.
   - Interactive changes in Demo mode (status updates, ticket creation, ticket resolution) are stored in browser `sessionStorage` and clearly badged as simulated—leaving the shared database unmodified.
   - Signed-in operators authenticate against `POST /auth/login` (salted `scrypt` password verification and HMAC-SHA256 Bearer tokens) with server-enforced `Admin` and `Employee` roles.

---

## Local Setup

### Prerequisites
- **Node.js** v20+ (v24 verified)
- **PostgreSQL** 14+ (local instance or managed PostgreSQL such as Neon)

### 1. Configure Environment Variables

Never commit `.env` files. Copy the provided examples and set real values:

**Backend (`ev-charger-api/.env`):**
```bash
cp ev-charger-api/.env.example ev-charger-api/.env
```
Configure:
- `DATABASE_URL`: PostgreSQL connection string (or `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` for local seeding)
- `AUTH_SECRET`: Strong random signing secret (minimum 16 characters; e.g. `openssl rand -hex 32`)
- `CORS_ORIGINS`: Comma-separated allowed frontend origins (e.g. `http://localhost:3000`)
- `TYPEORM_SYNCHRONIZE`: Set `true` only for initial local schema creation; keep `false` in production.

**Frontend (`ev-charger-dashboard/.env.local`):**
```bash
cp ev-charger-dashboard/.env.example ev-charger-dashboard/.env.local
```
Configure:
- `NEXT_PUBLIC_API_URL=http://localhost:3001`

### 2. Seed & Start Backend (`ev-charger-api`)

```bash
cd ev-charger-api
npm install

# Optional: override default dev passwords via SEED_ADMIN_PASSWORD / SEED_EMPLOYEE_PASSWORD / SEED_INACTIVE_PASSWORD
npm run seed

npm run start:dev
```
The API listens on `http://localhost:3001`.

### 3. Start Frontend (`ev-charger-dashboard`)

```bash
cd ev-charger-dashboard
npm install
npm run dev
```
Open `http://localhost:3000`.

### Local Verification & Testing

- **Backend unit & security e2e tests:**
  ```bash
  cd ev-charger-api
  npm test
  npm run test:e2e
  npm run build
  ```
- **Frontend lint & production build:**
  ```bash
  cd ev-charger-dashboard
  npm run lint
  npm run build
  ```

---

## Deployment Notes

- **Backend (`ev-charger-api`)**: Configured via `ev-charger-api/vercel.json` for serverless Node deployment (`src/main.ts` exports a cached NestJS Express handler) or standard Node hosting (`npm run build && npm run start:prod`). Set `DATABASE_URL`, `AUTH_SECRET`, `CORS_ORIGINS`, and `TYPEORM_SYNCHRONIZE=false` in the hosting environment.
- **Frontend (`ev-charger-dashboard`)**: Standard Next.js App Router deployment (e.g. Vercel). Set `NEXT_PUBLIC_API_URL` to the deployed `ev-charger-api` URL.

---

## Known Limitations

- **Infrastructure Registry vs. Hardware Telemetry**: The PostgreSQL dataset represents registered charging assets (`Indian_EV_Stations_Simplified.csv`) and operator-recorded or simulated operational statuses. There is no physical OCPP charger telemetry integration; HTTP polling reflects database state rather than live electrical meter readings.
- **Map Tile Provider Limits**: Public OpenStreetMap tiles are used without API keys for portfolio demonstration purposes; high-volume commercial deployments should switch to a dedicated SLA-backed tile provider.
- **In-Memory Rate Limiting**: The API's `RateLimitGuard` uses per-instance in-memory counters, which reset on cold starts in serverless environments. Multi-instance production deployments should use a shared store such as Redis.
- **Schema Migrations**: `TYPEORM_SYNCHRONIZE` is disabled in production to prevent destructive automatic schema changes; future schema changes should use explicit TypeORM migrations.
