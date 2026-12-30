# UniMeal free cloud deployment

This guide deploys the existing UniMeal application without changing its features:

- **Database:** TiDB Cloud Starter (MySQL-compatible, recommended) or Oracle MySQL HeatWave Always Free.
- **Backend API:** Render free web service.
- **Frontend/PWA:** Cloudflare Pages free plan.
- **Desktop app:** unchanged local mode by default; optional cloud mode through `CLOUD_APP_URL`.

The local XAMPP database remains the source of truth until the cloud copy has been verified. Keep
the existing backups in `backups/`; they are intentionally excluded from Git.

> Free-plan terms and limits can change. Confirm the current limits in each provider's dashboard
> and do not enable a paid plan.

> Aiven retired its free MySQL tier on 6 November 2026 and no new free MySQL services can be
> created there. The free targets below are TiDB Cloud Starter or Oracle MySQL HeatWave Always
> Free; do not enable an Aiven paid plan.

## 1. Prerequisites

- Node.js 18+ (Node 20 LTS recommended) and npm.
- Git for Windows.
- A GitHub account.
- Accounts for the chosen database provider, Render, and Cloudflare Pages.
- The local XAMPP database should be running. If it crashes, see the troubleshooting section.

Install Git if it is missing:

```powershell
winget install --id Git.Git --scope user --accept-source-agreements --accept-package-agreements
```

## 2. Create the free cloud database

Choose **one** option.

### Option A: TiDB Cloud Starter (recommended if you do not want to add a card)

1. Sign in to TiDB Cloud and create a **Starter** cluster in the region closest to Rwanda
   (Frankfurt or another nearby region).
2. Open the cluster's **Connect** panel and note the host, port (`4000`), username, and password.
3. Create a database named `unimeal` (or use the generated database and set `CLOUD_DB_NAME`
   accordingly).
4. Download the cluster CA certificate. You will use it as `CLOUD_DB_SSL_CA_PATH` locally and
   paste its contents into Render as `DB_SSL_CA`.
5. Keep the cluster at the free tier. Do not add a payment method or upgrade the cluster.

TiDB is MySQL-compatible, but it is not the same server as MariaDB 10.4. The migration script and
verification script are included so any incompatibility is caught before the app is switched over.
If TiDB rejects the schema, use Option B instead.

### Option B: Oracle MySQL HeatWave Always Free (real MySQL)

1. Sign in to Oracle Cloud and create a **MySQL HeatWave** DB system using an Always Free shape.
2. Create a database named `unimeal` and a database user for the application.
3. Allow connections from Render. Oracle may require configuring the DB system's network access
   rules; if Render's free service IP is not stable, use the provider's "public access" or
   allow-list option supported by Always Free.
4. Download the CA certificate for the DB system.
5. Keep the DB system at the Always Free tier. Oracle signup may require card identity
   verification even when the resource stays free.

Record these values somewhere safe:

```text
host
port
user
password
database name
CA certificate file
```

Do not paste passwords or certificates into chat, Git, or screenshots.

## 3. Import and verify the database

From the repository root:

```powershell
cd backend
Copy-Item .env.migration.example .env.migration
notepad .env.migration
```

Fill in the `CLOUD_DB_*` values. Example for TiDB:

```env
CLOUD_DB_HOST=gateway01.eu-central-1.prod.aws.tidbcloud.com
CLOUD_DB_PORT=4000
CLOUD_DB_USER=your_user
CLOUD_DB_PASSWORD=your_password
CLOUD_DB_NAME=unimeal
CLOUD_DB_SSL=true
CLOUD_DB_SSL_CA_PATH=C:\path\to\ca.pem
CLOUD_DB_SSL_REJECT_UNAUTHORIZED=true
MIGRATION_ALLOW_NONEMPTY=false
```

The importer uses the newest `backups/unimeal-*.sql` dump. It refuses to touch a non-empty
database and never drops existing tables. If the target database already contains tables, create
a fresh empty database first; do not set `MIGRATION_ALLOW_NONEMPTY=true` just to get past the
check.

Run:

```powershell
npm run db:import-cloud
npm run db:verify-cloud
```

Expected result with the fresh dump `backups/unimeal-20261117-144132.sql`: 20 tables, 346 rows,
29 foreign keys, and `Migration verification passed`.
The exact row counts may differ if the live local database changed after the dump was taken.

If the import fails:

- Do not retry with `MIGRATION_ALLOW_NONEMPTY=true` on a populated database.
- Keep the local XAMPP database and the backup intact.
- If the failure is a SQL compatibility error on TiDB, use Oracle MySQL HeatWave instead.

## 4. Put the project on GitHub

```powershell
cd C:\Users\olivi\food
git init
git add .
git commit -m "Prepare UniMeal for free cloud deployment"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Before committing, confirm that secrets and data are excluded:

```powershell
git status --short
git check-ignore -v backend\.env backend\.env.migration backups\unimeal-20261116-173011.sql
```

Only `.env.example` files should be tracked. The real `.env`, `.env.migration`, and `backups/`
must remain local.

## 5. Deploy the backend to Render

### Blueprint deployment

The repository includes `render.yaml`. In Render:

1. Create a new **Blueprint** and connect the GitHub repository.
2. Render reads `render.yaml` and creates the free `unimeal-api` service.
3. Fill in the variables marked `sync: false` in the Render dashboard:

| Variable | Value |
|---|---|
| `CLIENT_URL` | The Cloudflare Pages URL, e.g. `https://unimeal.pages.dev` |
| `DB_HOST` | Cloud database host |
| `DB_PORT` | `4000` for TiDB Cloud Starter; `3306` for MySQL HeatWave |
| `DB_USER` | Cloud database user |
| `DB_PASSWORD` | Cloud database password |
| `DB_NAME` | `unimeal` |
| `DB_SSL_CA` | Full contents of the downloaded CA PEM file |

`JWT_SECRET` and `QR_SECRET` are generated by Render. If you deploy manually instead, generate
long random values yourself and set them as secrets.

The service uses:

- Root directory: `backend`
- Build command: `npm ci --omit=dev`
- Start command: `npm start`
- Health check: `/api/health`

Wait for the deploy to become live, then check:

```powershell
Invoke-RestMethod https://YOUR-SERVICE.onrender.com/api/health
Invoke-RestMethod https://YOUR-SERVICE.onrender.com/api/health/db
```

Both must return `"success": true`.

Render free services sleep after about 15 minutes without traffic. The first request after sleep
can take roughly a minute. The frontend timeout has been raised to 60 seconds for this reason.

If the backend cannot connect to the database:

- Confirm `DB_SSL=true`.
- Prefer pasting the provider CA into `DB_SSL_CA` and keep
  `DB_SSL_REJECT_UNAUTHORIZED=true`.
- Use `DB_SSL_REJECT_UNAUTHORIZED=false` only temporarily while diagnosing; it disables
  certificate verification.
- Confirm the database allows connections from Render and that the port is correct.

## 6. Deploy the frontend to Cloudflare Pages

In Cloudflare Pages, create a project from the same GitHub repository:

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `20` |

Add the production environment variable:

```env
VITE_API_URL=https://YOUR-SERVICE.onrender.com/api
```

Keep the `/api` suffix and use HTTPS. `frontend/.nvmrc` pins Node 20 for the build. The files
`frontend/public/_redirects` and `frontend/public/_headers` are copied into `dist`; they provide
SPA routing, security headers, camera permission for the QR scanner, and no-cache rules for the
service worker.

After the first Pages deployment, copy the exact Pages URL (for example
`https://unimeal.pages.dev`) into Render's `CLIENT_URL` and redeploy the backend. If you add a
custom domain, add it as another comma-separated value in `CLIENT_URL`.

## 7. End-to-end verification

Use the deployed Pages URL, not localhost:

1. The app loads over HTTPS and the browser shows no mixed-content errors.
2. Log in as the admin account.
3. Admin dashboard, analytics, students, payments, announcements, and audit logs load.
4. A student can open the meal card and generate a QR code.
5. Staff can open the scanner; camera permission is requested.
6. A staff verification succeeds against the cloud database.
7. Refresh a deep link such as `/admin/students`; Pages returns the SPA instead of a 404.
8. Reload after 15+ minutes and allow the Render service to wake up.
9. Test the PWA install prompt and the offline shell if needed.

Do not switch users to the cloud deployment until steps 1-7 pass.

## 8. Desktop app

The desktop app keeps its current local XAMPP behavior by default. To make an installed copy open
the cloud deployment instead, create `%APPDATA%\UniMeal\.env`:

```env
CLOUD_APP_URL=https://YOUR-PROJECT.pages.dev
```

In cloud mode Electron does not start MySQL or the bundled API; it opens the hosted frontend in
the secure desktop window. Remove `CLOUD_APP_URL` to return to local mode. To ship the setting in
an installer, add it to the bundled `desktop/engine/.env` before running the desktop packaging
scripts. See `desktop/README.md`.

## 9. Backups and moving back

- Keep `backups/unimeal-20261117-144132.sql` as the current source dump and
  `backups/unimeal-20261116-173011.sql` plus the raw data-directory backup for rollback.
- Take a fresh logical dump before any future migration.
- The migration scripts never drop tables automatically.
- To return to local mode, remove `CLOUD_APP_URL` from the desktop config and run the normal
  local backend/frontend. The XAMPP database is not deleted or replaced by this deployment.

## 10. Cloud security notes

- Public student self-registration is disabled in code. Create all accounts from the admin console.
- The login-page demo shortcuts and plaintext passwords were removed from the UI and README. Rotate
  the passwords of all seeded accounts before exposing the deployment publicly.
- `DB_PORT` is a dashboard value in `render.yaml`; set it explicitly to match the cloud provider.

## 11. Troubleshooting

| Symptom | Fix |
|---|---|
| XAMPP MySQL crashes with an InnoDB assertion | Start it with native AIO disabled: `C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone --innodb-use-native-aio=0`. Use `--innodb-force-recovery=1` only for emergency reads after taking a backup. |
| Render shows `ECONNREFUSED` or DB timeout | Check `DB_HOST`, `DB_PORT`, `DB_SSL`, and the provider's network allow-list. |
| Browser CORS error | `CLIENT_URL` must exactly match the Pages origin, including `https://` and no path. |
| 404 on refresh at a deep link | Confirm `frontend/public/_redirects` is present in the Pages build output. |
| `sw.js` is stale | Confirm `_headers` is deployed; hard-refresh once or use the in-app update prompt. |
| Frontend still calls localhost | Set `VITE_API_URL` in Cloudflare Pages and redeploy; Vite bakes it in at build time. |
| TiDB import fails on a schema statement | Use Oracle MySQL HeatWave Always Free instead; do not weaken the safety checks. |
