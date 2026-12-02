# Smart Bakery AI — API (NestJS)

REST API for the web app and the Flutter app. The contract is [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml) (browse it in [`docs/api/api-reference.html`](../../docs/api/api-reference.html)).

**Status:** Phase 1 (Foundation) is implemented: sign-in, users, roles and permissions, branches, settings, payment accounts, units, taxes, categories, products and variants, stock items, audit log, health. The other phases' tables already exist in the database; their endpoints come phase by phase.

---

## Run it locally with XAMPP (Windows)

### 1. Install once

| What | Why | Where |
|---|---|---|
| **XAMPP** | Provides the database (MariaDB, shown as "MySQL" in XAMPP) | apachefriends.org |
| **Node.js 24 LTS** | Runs the API. It ships **npm 11**, which this project needs (npm 10.9 crashes installing it). | nodejs.org |
| Git | Get the code | git-scm.com |

You **don't** need XAMPP's Apache or PHP for the API. Start Apache only if you want phpMyAdmin.

### 2. Start the database

Open the **XAMPP Control Panel** and click **Start** next to **MySQL**.

### 3. Configure

Run these in a terminal (PowerShell) inside the repository. Go to the API folder:

```bash
cd apps/api
```

Install the packages:

```bash
npm install
```

Create your settings file from the example:

```bash
copy .env.example .env
```

Open `.env` in a text editor and set two values:

- `JWT_ACCESS_SECRET`: paste the output of the command below.
- `SEED_OWNER_PASSWORD`: the first password for the owner account (at least 10 characters; you'll be asked to change it).

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

The database settings in `.env.example` already match a fresh XAMPP install (`root`, no password, port 3306). If you set a root password in XAMPP, put it in `DB_PASSWORD`.

### 4. Create the database, tables and starting data

```bash
npm run db:setup
```

This builds the API, creates the `smart_bakery` database (utf8mb4), creates all 82 tables, and adds the starting data: roles and permissions, units, GST categories, the main branch, payment accounts, settings and the owner account. It's safe to run again; it never overwrites what you've changed.

### 5. Start the API

For development (restarts on code changes):

```bash
npm run start:dev
```

Check it at <http://localhost:3000/api/v1/health>. You should see `"status":"ok"`.

Sign in with the owner email and password from `.env`, either from the Flutter app (with `USE_MOCK=false`) or with any HTTP client:

```bash
curl -X POST http://localhost:3000/api/v1/auth/login -H "Content-Type: application/json" -H "X-Client-Type: mobile" -d "{\"login\":\"owner@bakery.local\",\"password\":\"YOUR_PASSWORD\"}"
```

### Troubleshooting

| You see | Fix |
|---|---|
| `connect ECONNREFUSED 127.0.0.1:3306` | MySQL isn't started in the XAMPP Control Panel (or uses another port: set `DB_PORT`). |
| `Access denied for user 'root'` | Set `DB_PASSWORD` to your XAMPP root password. |
| `Invalid configuration ... JWT_ACCESS_SECRET` | The secret is missing or shorter than 32 bytes. Generate one as shown above. |
| `npm error Cannot read properties of null (reading 'edgesOut')` | Old npm. Install Node 24 LTS, or run `npm install -g npm@11`. |
| `No owner user created` after the seed | Set `SEED_OWNER_PASSWORD` in `.env` and run `npm run db:seed` again. |
| Flutter app on an Android emulator can't connect | Use `API_BASE_URL=http://10.0.2.2:3000/api/v1`. On a real phone, use your PC's LAN IP and allow port 3000 in Windows Firewall. |

---

## Commands

| Command | What it does |
|---|---|
| `npm run start:dev` | Run with auto-reload |
| `npm run build` then `npm run start:prod` | Production build and run |
| `npm run db:setup` | Build, create the database, migrate, seed |
| `npm run db:migrate` | Apply pending migrations. `-- show` lists them; `-- revert` undoes the last one |
| `npm run db:seed` | Insert missing starting data (safe to repeat) |
| `npm test` | Unit tests and the API contract test (no database needed) |
| `npm run test:e2e` | End-to-end tests against a real database. Uses a separate `smart_bakery_e2e` database, which it drops and recreates. |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run schema:sync` | Copy `docs/erd/schema.sql` into the initial migration (after editing the schema) |

---

## How it's built

```
src/
  main.ts, app.factory.ts, app.module.ts   bootstrap, global prefix /api/v1, CORS, guards, envelope
  config/config.ts                         .env → validated config (fails fast with a clear message)
  database/                                entities, data source (UTC sessions), migrations, seed
  common/                                  error envelope + error codes, validation, request id, audit log
  auth/                                    login, tokens, cookies/CSRF, AccessGuard (auth → branch → permission)
  modules/                                 users, org (branches, settings, payment accounts), reference (units, taxes),
                                           catalog (categories, products, variants, items), audit
  contract.spec.ts                         every route checked against docs/api/openapi.yaml
test/api.e2e-spec.ts                       end-to-end suite (real MySQL / MariaDB)
```

Rules the code follows (from the PRD and API contract):

- **Same response shape everywhere:** `{ success, data, meta? }`, or `{ success:false, message, errorCode, details[], requestId }`. Database errors are translated (duplicate → `409 DUPLICATE`, row still in use → `409 CONFLICT`); internal errors never leak details.
- **Money and quantities are strings** end to end (DECIMAL columns are never read as JavaScript floats).
- **Times are UTC** in the database. Every connection runs `SET time_zone = '+00:00'`, because XAMPP's server uses your PC's local time (IST). Business dates are IST.
- **Access control is enforced by one global guard,** in this order: sign-in (bearer for mobile, cookie + CSRF for web), then the `X-Branch-Id` branch check, then the route's permission (`docs/rbac/permissions.yaml`). Routes are closed unless marked `@Public()`.
- **Sign-in:** argon2id hashes. Unknown logins take as long as wrong passwords. 5 failures lock the account for 15 minutes. Refresh tokens rotate, and a reused one revokes the whole session family.
- **Writes that matter are audited** (`audit_logs`, in the same transaction). Updates use conditional `UPDATE`s (optimistic locking with `version` on variants) instead of read-then-save.

### Database compatibility

CI runs the full test suite on **MariaDB 10.4** (the version XAMPP ships) and **MySQL 8.0**, with the database server's clock set to IST like a PC. Use XAMPP for development and **MySQL 8 for production** (`DB_TYPE=mysql`).

### Not in Phase 1 yet

- **File uploads** (`/attachments`): waiting on the storage choice (local disk or S3-compatible). Phase 2.
- **Idempotency keys:** added with the first money/stock endpoints (POS, goods receiving) in Phase 2.
- **Redis:** not needed yet. Rate limits are kept in memory, so a single API process is the supported setup until Redis is added for background jobs.
