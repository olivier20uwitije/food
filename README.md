# UniMeal

University Digital Meal Card, Restaurant Stock Management & Information System.

UniMeal replaces paper meal slips with a secure, QR-based digital meal card, and adds a full
restaurant stock management module, financial analytics, a bilingual AI assistant, and a
role-based administration console. It is a two-part application:

- **`backend/`** — REST API (Node.js + Express + MySQL)
- **`frontend/`** — Single-page web app (React + Vite + Tailwind CSS)

For the free online deployment (TiDB/Oracle + Render + Cloudflare Pages), see
[`DEPLOYMENT.md`](DEPLOYMENT.md).

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Architecture](#architecture)
4. [Project structure](#project-structure)
5. [Prerequisites](#prerequisites)
6. [Getting started](#getting-started)
7. [Demo accounts](#demo-accounts)
8. [Roles and permissions](#roles-and-permissions)
9. [How the key flows work](#how-the-key-flows-work)
10. [API reference](#api-reference)
11. [Database tables](#database-tables)
12. [Environment variables](#environment-variables)
13. [NPM scripts](#npm-scripts)
14. [Deployment](#deployment)
15. [Troubleshooting](#troubleshooting)
16. [Known limitations](#known-limitations)

---

## Features

### Student
- Digital meal card with a short-lived, single-use QR code (auto-refreshing).
- One-time backup code for when the QR camera/scanner is unavailable.
- Overview of entitlement (meals remaining, subscription status, balance).
- Lunch and dinner history with a monthly summary.
- Bilingual (English / Kinyarwanda) **AI assistant** for university questions.
- Profile management and password change.

### Restaurant staff
- Live QR scanner (camera) plus manual token entry.
- Backup-code verification using the student number + one-time code.
- Eligibility verification: active subscription, correct meal window, no duplicate meal.
- Daily service records and overview counters.

### Stock manager
- Dashboard with stock value, low-stock and expiring items.
- Stock items, categories, suppliers, and suppliers directory.
- Stock movements (in / out / adjustment / waste / consumption) with running balance.
- Purchases with line items (records a purchase and increases stock atomically).
- Alerts for low stock and expiry (7-day warning).
- Reports with CSV export and consumption-rule management.

### Administrator
- Overview statistics and **financial analytics** (revenue, subscriptions, meals served,
  purchase spend, consumption cost, waste, gross margin, stock value, trends).
- Manage students, restaurant staff, and stock managers (create, edit, reset password).
- Manage meal packages and record payments (activates subscriptions).
- Meal records with CSV export.
- Announcements and AI knowledge-base content.
- Audit logs and AI query history.

### Cross-cutting
- JWT authentication, bcrypt password hashing, role-based access control.
- Request validation with Zod, Helmet, CORS allow-list, rate limiting.
- Database transactions for multi-step operations (meal verify, purchases, payments).
- Dark mode, responsive layout, and an accessible UI.
- Installable PWA with an offline app shell, custom install prompt, and automatic update checks.

---

## Tech stack

| Layer     | Technology |
|-----------|------------|
| Backend   | Node.js, Express 4, MySQL (`mysql2/promise`), JWT, bcryptjs, Zod, Helmet, Morgan, express-rate-limit |
| Frontend  | React 18, React Router 6, Vite 5, Tailwind CSS 3, Axios, lucide-react, qrcode.react, html5-qrcode |
| Database  | MySQL 8 / MariaDB 10.4 (InnoDB, `utf8mb4`) |

---

## Architecture

```
Browser (React SPA, port 5173)
   │  axios  /api/*   (Vite dev proxy → http://localhost:5000)
   ▼
Express API (port 5000)
   │  routes → middleware (auth, validate, rate-limit) → services → MySQL pool
   ▼
MySQL database  (unimeal)
```

- The frontend stores the JWT in `localStorage` under `unimeal_token` and sends it as a
  `Bearer` token. The theme preference is stored under `unimeal_theme`.
- In development, Vite proxies `/api` to the backend, so `VITE_API_URL=/api` works with no CORS
  configuration. In production, set `VITE_API_URL` to the full API URL and add the frontend
  origin to the backend `CLIENT_URL`.
- All API responses use the shape `{ success: boolean, data?: any, message?: string }`.

---

## Project structure

```text
food/
├── backend/                 # REST API (Express + MySQL)
│   └── src/
├── frontend/                # React SPA (Vite + Tailwind)
│   └── src/
├── desktop/                 # Windows Electron desktop app
│   ├── electron/            # main/preload, splash/error, MySQL helpers
│   ├── scripts/             # engine bundling & icon generation
│   └── README.md            # desktop setup/build notes
└── README.md
```

For backend/frontend internals, see source folders and desktop/README.md for packaging.
## Prerequisites

- **Node.js** 18+ (Node 20 LTS recommended) and npm
- **MySQL** 8+ or MariaDB 10.4 server running locally (or reachable), with a user that can create databases
- Git (required for cloud deployment)

---

## Getting started

### 1. Backend

```powershell
cd backend
npm install
```

Create the environment file by copying `.env.example` to `.env` and editing the values:

```
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=unimeal

# Set DB_SSL=true for a cloud MySQL provider. Prefer a CA file over disabling verification.
DB_SSL=false
DB_SSL_CA_PATH=
DB_SSL_CA=
DB_SSL_REJECT_UNAUTHORIZED=true

JWT_SECRET=replace_with_a_long_random_string
JWT_EXPIRES_IN=8h
QR_SECRET=replace_with_another_long_random_string
QR_TOKEN_TTL_SECONDS=120

ENFORCE_MEAL_WINDOWS=false
```

Create the database, apply the schema, and load demo data:

```powershell
npm run db:setup
```

Then start the API:

```powershell
npm run dev      # nodemon, auto-reload
# or
npm start        # plain node
```

The API listens on `http://localhost:5000`. Verify it with:

```
GET http://localhost:5000/api/health
```

### 2. Frontend

In a second terminal:

```powershell
cd frontend
npm install
```

Create `frontend/.env` (optional in dev; the Vite proxy already forwards `/api`):

```
VITE_API_URL=/api
```

Run the dev server:

```powershell
npm run dev
```

Open `http://localhost:5173`. Sign in with an administrator-created account. Public self-registration is disabled.

### 3. Production build

```powershell
cd frontend
npm run build      # outputs static files to frontend/dist
npm run preview    # serve the production build locally
```

### 4. PWA installation and offline testing

The service worker is registered for production builds only, so use the preview server (or a
deployed HTTPS site) when testing installation:

```powershell
cd frontend
npm run build
npm run preview
```

Open the printed `http://localhost:4173` URL in Chrome or Edge. Localhost is treated as a secure
context, so installation and service workers work there.

- **Chrome / Edge (Windows):** use the install button in the address bar, the browser menu
  ("Install UniMeal" / "Apps → Install this site as an app"), or the in-app "Install UniMeal"
  prompt. The app then opens in its own standalone window.
- **Chrome (Android):** open the site, tap the menu, then **Add to Home screen → Install**. The
  app launches full-screen from the home screen.
- **Offline:** the app shell, icons, CSS, JS and previously viewed images/fonts are cached.
  Dynamic `/api/*` requests are always sent to the network and are never cached. If a navigation
  cannot be served, `offline.html` is shown. API data pages require a connection.
- **Updates:** a new service worker is detected on later visits; use the in-app **Update now**
  prompt (or close all app windows) to activate it.
- **Production HTTPS:** service workers only run on HTTPS (or localhost). Serve `frontend/dist`
  behind HTTPS, keep `/sw.js` and `/manifest.webmanifest` at the site root, and configure the web
  server to fall back to `index.html` for client-side routes.

The PWA files live in `frontend/public/`: `manifest.webmanifest`, `sw.js`, `offline.html`, and
`icons/`.

---

## Demo accounts

`npm run db:seed` creates local-only demo accounts for admin, staff, stock manager and student
roles. Their passwords are defined in `backend/src/db/seed.js` and must never be used on a public
deployment. Rotate every seeded password before exposing this application online; create real
accounts from the admin console instead.

Seeded meal packages:

| Package                     | Scope          | Price (RWF) | Days |
|-----------------------------|----------------|-------------|------|
| Full Meal Plan              | lunch + dinner | 45,000      | 30   |
| Lunch Plan                  | lunch          | 25,000      | 30   |
| Dinner Plan                 | dinner         | 25,000      | 30   |
| Full Meal Plan - Semester   | lunch + dinner | 165,000     | 120  |

---

## Roles and permissions

| Capability                          | Student | Staff | Stock manager | Admin |
|-------------------------------------|:------:|:-----:|:-------------:|:-----:|
| Meal card / QR token                |   ✓    |       |               |       |
| Scan & verify meals                 |        |   ✓   |               |       |
| Stock items / movements / purchases |        |       |       ✓       |       |
| Suppliers / consumption rules       |        |       |       ✓       |       |
| Stock reports & alerts              |        |   ✓*  |       ✓       |       |
| AI assistant                        |   ✓    |       |               |       |
| Manage users & packages             |        |       |               |   ✓   |
| Payments / announcements            |        |       |               |   ✓   |
| Financial analytics                 |        |       |               |   ✓   |
| AI knowledge & audit logs           |        |       |               |   ✓   |

\* Staff can read stock dashboard/alerts; manage operations require stock manager or admin.

After login the user is redirected to their role home: `/student`, `/staff`, `/stock`, or
`/admin` (see `roleHome` in `frontend/src/utils/format.js`).

---

## How the key flows work

### Meal verification (QR)
1. The student opens **Meal Card**; the app requests `POST /api/meals/qr-token`.
2. The backend generates a random token, stores its SHA-256 hash with an expiry
   (`QR_TOKEN_TTL_SECONDS`, default 120s), and returns the raw token as a QR code.
3. Staff scan the code (or enter the token manually) → `POST /api/staff/verify`.
4. The backend validates: token not expired/used, active subscription, correct meal window
   (if `ENFORCE_MEAL_WINDOWS=true`), and no duplicate meal for that day/type.
5. On success it marks the token used, writes a `meal_records` row, and (inside the same
   transaction) applies stock consumption — see below.

### Backup code (QR fallback)
1. If the QR code cannot be scanned, the student taps **Generate backup code**
   (`POST /api/meals/backup-code`).
2. The backend creates an 8-character code such as `K7M4-P9QX`, stores only its HMAC-SHA-256
   hash with a short expiry (`BACKUP_CODE_TTL_SECONDS`, default 180s), and returns the code
   once. Generating a new code cancels any previous unused code.
3. Staff enter the student number and the code → `POST /api/staff/verify-backup`.
4. The code is single-use, bound to that student number, and locks after
   `BACKUP_CODE_MAX_ATTEMPTS` wrong attempts. Verification attempts are also rate-limited.
5. The same subscription, meal-window and duplicate-meal checks run before the meal is
   recorded, with the channel stored as `backup_code` for auditing.

### Automatic stock consumption
- `consumption_rules` map a meal type (lunch / dinner / all) to a stock item and quantity.
- When a meal is verified, `services/stock.js → applyMealConsumption` deducts the configured
  quantities, writes `stock_movements` rows of type `consumption`, and updates item balances.
- This keeps inventory in sync with meals actually served, with no manual entry.

### Purchases
- Creating a purchase (`POST /api/stock/purchases`) records the purchase and its line items and,
  in one transaction, increases each item's quantity and writes `in` movements with the new
  running balance. Invoice numbers are unique.

### AI assistant
- It is a **rule-based retrieval system** over the `ai_knowledge` table (not an external LLM).
- Matching normalizes text, removes stop words, and scores each knowledge entry using keyword
  phrases, category synonym hints, and fuzzy token overlap. Results below a threshold fall back
  to a safe "contact the responsible office" answer.
- Answers are returned in English or Kinyarwanda. Administrators curate entries from the
  **AI Knowledge** page.

---

## API reference

Base URL: `http://localhost:5000/api`. All routes except `/health` and `/auth/login` require
`Authorization: Bearer <token>`.

### Auth — `/api/auth`
| Method | Path               | Description                       |
|--------|--------------------|-----------------------------------|
| POST   | `/login`           | Log in, returns JWT + user        |
| GET    | `/me`              | Current user profile              |
| POST   | `/change-password` | Change own password               |
| POST   | `/logout`          | Log out                           |

### Student — `/api/students`
`GET /dashboard`, `GET /subscription`, `GET /history`, `GET /announcements`,
`GET /payments`, `PATCH /profile`, `GET /meal-summary`

### Meals — `/api/meals`
`POST /qr-token` — generate a single-use meal QR token.
`POST /backup-code` — generate a short one-time fallback code (student only).

### Staff — `/api/staff`
`GET /overview`, `POST /verify`, `POST /verify-backup`, `GET /records`, `GET /students`, `GET /config`

### Stock — `/api/stock`
`GET /dashboard`, `GET /alerts`, `GET /reports`, `GET /reports/export`
- Categories: `GET|POST /categories`, `PATCH|DELETE /categories/:id`
- Suppliers: `GET|POST /suppliers`, `PATCH|DELETE /suppliers/:id`
- Items: `GET|POST /items`, `GET /items/:id`, `PATCH|DELETE /items/:id`
- Movements: `GET|POST /movements`
- Purchases: `GET|POST /purchases`, `GET /purchases/:id`, `PATCH /purchases/:id/status`,
  `DELETE /purchases/:id`
- Consumption rules: `GET|POST /consumption-rules`, `PATCH|DELETE /consumption-rules/:id`

### Analytics — `/api/analytics` (admin)
`GET /overview` — revenue, subscriptions, meals, purchase spend, consumption cost, waste,
margin, stock value, trends.

### Admin — `/api/admin` (admin)
- `GET /stats`, `GET /reports`
- Students: `GET|POST /students`, `PATCH /students/:id`, `POST /students/:id/reset-password`
- Staff: `GET|POST /staff`, `PATCH /staff/:id`, `POST /staff/:id/reset-password`
- Stock managers: `GET|POST /stock-managers`, `PATCH /stock-managers/:id`,
  `POST /stock-managers/:id/reset-password`
- Packages: `GET|POST /packages`, `PATCH|DELETE /packages/:id`
- Payments: `GET|POST /payments`
- Meals: `GET /meal-records`, `GET /meal-records/export`
- Announcements: `GET|POST /announcements`, `PATCH|DELETE /announcements/:id`
- Knowledge: `GET|POST /knowledge`, `PATCH|DELETE /knowledge/:id`
- `GET /audit-logs`, `GET /ai-queries`

### Announcements — `/api/announcements`
`GET /` — announcements visible to the current user's audience.

### AI — `/api/ai`
`POST /ask` (body: `{ question, language }`, `language` = `en` | `rw`), `GET /suggestions`.

### Health
`GET /api/health` — service status (no auth).
`GET /api/health/db` — database connectivity and latency (no auth).

---

## Database tables

| Table               | Purpose |
|---------------------|---------|
| `users`             | All accounts (role: student / staff / stock_manager / admin) |
| `student_profiles`  | Student number, program, department, year |
| `staff_profiles`    | Staff/stock-manager number, restaurant, position |
| `meal_packages`     | Meal plans (scope, price, duration) |
| `subscriptions`     | Active/expired meal subscriptions per student |
| `payments`          | Recorded payments (method, reference, status) |
| `qr_tokens`         | Hashed single-use meal tokens with expiry |
| `meal_backup_codes` | Hashed, short-lived, single-use fallback codes with attempt limits |
| `meal_records`      | Served meals (unique per student/date/type) |
| `announcements`     | Audience-targeted announcements |
| `ai_knowledge`      | Curated AI answers (EN/RW) + keywords + office |
| `ai_queries`        | Log of assistant questions and matches |
| `audit_logs`        | Audit trail of sensitive actions |
| `stock_categories`  | Inventory categories |
| `suppliers`         | Supplier directory |
| `stock_items`       | Inventory items with quantity, reorder level, expiry |
| `purchases`         | Purchase headers (supplier, invoice, total) |
| `purchase_items`    | Purchase line items |
| `stock_movements`   | Every stock change with running balance |
| `consumption_rules` | Per-meal item quantities auto-deducted on service |

---

## Environment variables

### Backend (`backend/.env`)
| Variable                 | Required | Default                 | Notes |
|--------------------------|:--------:|-------------------------|-------|
| `NODE_ENV`               | no       | `development`           | `production` enables strict CORS |
| `PORT`                   | no       | `5000`                  | API port |
| `CLIENT_URL`             | no       | `http://localhost:5173` | Comma-separated CORS allow-list |
| `DB_HOST`                | yes      | —                       | MySQL host |
| `DB_PORT`                | no       | `3306`                  | MySQL port |
| `DB_USER`                | yes      | —                       | MySQL user |
| `DB_PASSWORD`            | no       | ``                      | MySQL password |
| `DB_NAME`                | yes      | —                       | Database name |
| `DB_SSL`                 | no       | `false`                 | Enable TLS for a cloud MySQL provider |
| `DB_SSL_CA_PATH`         | no       | —                       | Path to the provider CA PEM file |
| `DB_SSL_CA`              | no       | —                       | CA PEM text (use `\n` for line breaks) |
| `DB_SSL_REJECT_UNAUTHORIZED` | no   | `true`                  | Keep `true` in production |
| `JWT_SECRET`             | yes      | —                       | Long random string |
| `JWT_EXPIRES_IN`         | no       | `8h`                    | Token lifetime |
| `QR_SECRET`              | yes      | —                       | Secret for QR token hashing |
| `QR_TOKEN_TTL_SECONDS`   | no       | `120`                   | QR code validity |
| `BACKUP_CODE_TTL_SECONDS` | no      | `180`                   | Backup code validity (fallback method) |
| `BACKUP_CODE_MAX_ATTEMPTS` | no     | `5`                     | Wrong attempts before a backup code is cancelled |
| `ENFORCE_MEAL_WINDOWS`   | no       | `false`                 | Enforce lunch 10:00–16:00 / dinner 17:00–22:00 (Africa/Kigali) |

The app **exits on start** if any required variable is missing.

### Frontend (`frontend/.env`)
| Variable       | Default | Notes |
|----------------|---------|-------|
| `VITE_API_URL` | `/api`  | API base URL; in production use `https://<render-service>.onrender.com/api` |

---

## NPM scripts

### Backend
| Script             | Command |
|--------------------|---------|
| `npm run dev`      | Start API with nodemon |
| `npm start`        | Start API with node |
| `npm run db:migrate` | Create database + apply `schema.sql` |
| `npm run db:seed`  | Load demo data |
| `npm run db:setup` | migrate + seed |
| `npm run db:import-cloud` | Import the newest backup into the database configured by `backend/.env.migration` |
| `npm run db:verify-cloud` | Compare local and cloud table names, row counts, foreign keys, and auto-increment values |
| `npm run check`    | Syntax-check `src/server.js` |

### Frontend
| Script            | Command |
|-------------------|---------|
| `npm run dev`     | Start Vite dev server (port 5173) |
| `npm run build`   | Production build to `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint`    | ESLint (requires ESLint to be installed) |

### Desktop (Windows)
| Script                  | Command |
|-------------------------|---------|
| `npm start`             | Launch Electron (requires prepared engine) |
| `npm run build:frontend`| Build the web frontend |
| `npm run prepare-engine`| Bundle backend + frontend into `desktop/engine/` |
| `npm run dist`          | Build NSIS installer to `desktop/release/` |
| `npm run dist:dir`      | Build unpacked app directory |
| `npm run smoke`         | Headless startup/health/render smoke test |

See [`desktop/README.md`](desktop/README.md) for prerequisites and setup.

---

## Deployment

The recommended free deployment is:

- **Database:** TiDB Cloud Starter (no card) or Oracle MySQL HeatWave Always Free (real MySQL).
- **API:** Render free web service using `render.yaml`.
- **Frontend/PWA:** Cloudflare Pages using `frontend/public/_redirects` and `_headers`.
- **Desktop:** existing local XAMPP mode by default; optional cloud mode via `CLOUD_APP_URL`.

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for account setup, database creation, import/verification,
environment variables, deploy steps, and the end-to-end test checklist.

The migration scripts are safety-first:

```powershell
cd backend
Copy-Item .env.migration.example .env.migration
# Fill in CLOUD_DB_* and the CA certificate path.
npm run db:import-cloud
npm run db:verify-cloud
```

The importer never drops existing tables and refuses a non-empty target database unless
`MIGRATION_ALLOW_NONEMPTY=true` is explicitly set. Do not disable that guard on a populated
database.

---

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `ECONNREFUSED 127.0.0.1:3306` | MySQL is not running, or wrong `DB_*` values in `.env`. Start MySQL and re-run `npm run db:setup`. |
| XAMPP MySQL crashes with an InnoDB assertion | Start `mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone --innodb-use-native-aio=0`. Use force recovery only for emergency reads after backing up. |
| `[config] Missing required environment variable` | A required backend `.env` value is empty. Fill in `DB_*`, `JWT_SECRET`, `QR_SECRET`. |
| Cloud API times out or returns `ECONNREFUSED` | Confirm the database host/port and TLS settings; check the provider's network allow-list and Render logs. |
| Browser CORS error after deploying | Set Render `CLIENT_URL` to the exact Cloudflare Pages origin, including `https://` and no path. |
| Render service is slow on the first request | Free services sleep after about 15 minutes. The frontend uses a 60-second timeout for cold starts. |
| Frontend shows network/CORS errors | Ensure the backend is on port 5000 and, in dev, that `VITE_API_URL=/api` (the Vite proxy handles forwarding). |
| `'eslint' is not recognized` | ESLint is not installed. Install it or skip `npm run lint`. |
| Meal verify fails with "outside meal window" | `ENFORCE_MEAL_WINDOWS=true`. Set it to `false` for unrestricted demo use. |
| Vite build warns "chunks larger than 500 kB" | Informational only; the build still succeeds. Consider code-splitting later. |
| Install prompt does not appear | Use `npm run build && npm run preview` (not the Vite dev server), open the site over `localhost` or HTTPS, and reload once so the service worker can activate. |
| Kinyarwanda text looks garbled in the console | Ensure the database uses `utf8mb4`. The schema sets this automatically. |

---

## Known limitations

- The AI assistant is a rule-based matcher over curated content — it is intentionally not an
  external LLM, so answers are limited to entries in `ai_knowledge`.
- `npm run lint` is defined but ESLint is not included in `devDependencies`.
- The production bundle is a single chunk (a code-splitting warning is emitted at build time).
- Demo university content (offices, emails, policies) is illustrative and should be replaced via
  the admin dashboards before real use.
- Render free services sleep after inactivity, so the first API request after a quiet period can
  take roughly a minute.
- Free database tiers have storage, connection, and request limits; check the provider dashboard
  before importing larger production data.
