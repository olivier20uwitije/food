# UniMeal Desktop (Windows)

Electron desktop shell for UniMeal. It bundles the React frontend and Node/Express backend into one app, starts the local API automatically, and connects to an existing local MySQL/MariaDB database (XAMPP).

## Prerequisites

- Windows with [Node.js](https://nodejs.org/) installed
- [XAMPP](https://www.apachefriends.org/) (or another local MySQL/MariaDB) with the `unimeal` database prepared
- Backend dependencies installed and configured: `backend/node_modules` and a valid `backend/.env`
- Frontend dependencies installed: `frontend/node_modules`

> The desktop app **does not create or overwrite databases**. It only starts/connects to your existing local MySQL/MariaDB service.

## One-time setup

From the project root:

```powershell
# 1. Backend env + database
cd backend
Copy-Item .env.example .env   # then edit DB_*, JWT_SECRET, QR_SECRET
npm install
npm run db:setup              # creates schema + demo data (first time only)

# 2. Frontend deps
cd ../frontend
npm install

# 3. Desktop deps
cd ../desktop
npm install
```

## Run in development

Builds the frontend, prepares the bundled engine, then launches Electron:

```powershell
cd desktop
npm run build:frontend
npm run prepare-engine
npm start
```

`prepare-engine` copies `backend/src`, `backend/node_modules`, `backend/.env`, and `frontend/dist` into `desktop/engine/` (gitignored). Re-run it after backend or frontend changes.

## Build an installer

```powershell
cd desktop
npm run dist        # NSIS installer -> desktop/release/
# or
npm run dist:dir    # unpacked directory build (faster for testing)
```

## Configuration

On startup the app reads environment values from the bundled `engine/.env`. To override on a machine without rebuilding, create `%APPDATA%\UniMeal\.env` with any of:

```env
XAMPP_DIR=C:\xampp
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=unimeal
```

### Connect the desktop app to the online deployment

By default the desktop app keeps working exactly as before: it starts the bundled API and
connects to local XAMPP MySQL. To use the cloud deployment instead, set `CLOUD_APP_URL` to the
public frontend URL. In cloud mode the app does not start MySQL or the local API; it opens the
hosted site in the secure Electron window.

```env
CLOUD_APP_URL=https://your-project.pages.dev
```

Put this in the bundled `engine/.env` before packaging, or in `%APPDATA%\UniMeal\.env` on an
installed copy. Remove the line to return to local XAMPP mode. Use the cloud mode when you want
the desktop app to work without your computer running MySQL.

## Notes

- The API runs locally on an auto-selected port and serves the bundled frontend; the app loads it in a secure Electron window (context isolation, no node integration).
- Camera access for QR scanning is allowed only for the app's local origin.
- PWA service worker/install prompts are disabled inside the desktop shell.
- Logs are written to `%APPDATA%\UniMeal\logs\unimeal.log`.
- `npm run smoke` runs a headless startup/health/render smoke test.
