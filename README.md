# رکاب (Rekab): navigation & ride tracking for ADV riders

Source is public for viewing only; see LICENSE.

Third-party material keeps its own terms: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

Monorepo: Expo mobile app, Next.js admin panel and public web, Fastify API, shared TypeScript packages.
The plan and milestones are in [`docs/PLAN.md`](docs/PLAN.md), the decisions in [`docs/DECISIONS.md`](docs/DECISIONS.md), and every env var in [`docs/ENV.md`](docs/ENV.md).

**Everything runs on mock providers by default.** You don't need any API keys.

**To try the app on a phone,** see [`docs/PREVIEW.md`](docs/PREVIEW.md): one APK and one command.

---

## Quick start on Windows (API + admin + web, ~10 minutes)

### 1. Install once
| Tool | How |
|---|---|
| **Node.js 22 LTS** (≥ 22.12) | https://nodejs.org (LTS installer), or `nvm-windows` → `nvm install 22` |
| **pnpm 10** | In a terminal: `corepack enable` (ships with Node 22). If that's refused, run as admin, or `npm i -g pnpm@10` |
| **Docker Desktop** | https://www.docker.com/products/docker-desktop (WSL 2 backend). Start it and wait until it reports "running" |
| **Git** | https://git-scm.com. The repo forces LF line endings via `.gitattributes`, so the default settings are fine |

### 2. Run (PowerShell or cmd, from the repo folder)
```bash
copy .env.example .env
```
```bash
pnpm install
```
```bash
pnpm infra:up
```
```bash
pnpm db:migrate
```
```bash
pnpm db:seed
```
```bash
pnpm dev
```

- API: http://localhost:4000/health · API docs (OpenAPI UI): http://localhost:4000/docs
- Admin: http://localhost:3000. It should say «همه‌چیز سالم است» and list every provider as `mock`.
- Public web: http://localhost:3001. The map has no background until you build one (`data/README.md`, section 3); everything else works.

Riders and business owners sign in on the public web with any Iranian mobile number, and the code is printed in the same place. To sign in to the admin, make your phone a superadmin (written to the audit log), then open http://localhost:3000/login. In dev the code is printed in the API console, or open `http://localhost:4000/dev/otp?phone=%2B989121234567`:
```bash
pnpm --filter @ride/api user:role 09121234567 superadmin
```

Stop with `Ctrl+C`, then `pnpm infra:down`.

### 3. Verify
```bash
pnpm check
```
This runs lint, typecheck and unit tests for every package, plus the admin Playwright smoke test. Playwright needs its browser once: `pnpm --filter @ride/admin exec playwright install chromium`.

The integration tests need Docker running (`pnpm infra:up`). They cover the API against real Postgres and Redis, plus Playwright for the admin and the public web against a real API:
```bash
pnpm test:integration
```

### Troubleshooting
- **Port 5432 or 6379 already in use** (a local Postgres or Redis): set `POSTGRES_PORT=5433` before `pnpm infra:up`, and change the port in `DATABASE_URL` in `.env` to match.
- **`pnpm install` is slow or blocked** (common on Iranian networks): point pnpm at a registry mirror you trust with `pnpm config set registry <url>`.
- **Next.js telemetry timeouts** in logs are harmless. Silence them with `npx next telemetry disable`.
- **The API exits with `ProviderNotImplementedError`**: you selected a real provider whose adapter lands in a later milestone. Set it back to `mock` in `.env`.

---

## Mobile app (Android, longer first-time setup)

The app uses native modules (MapLibre, op-sqlite), so it runs in an **Expo dev build**, not Expo Go.
The first build downloads the Android SDK and Gradle dependencies. **Budget 20–30 minutes** the first time; after that it's a few minutes.

1. Install **Android Studio**, open *SDK Manager*, install an Android SDK (API 34+), and create an emulator in *Device Manager*.
2. Set `ANDROID_HOME` (usually `%LOCALAPPDATA%\Android\Sdk`) and add `%ANDROID_HOME%\platform-tools` to `PATH`.
3. Build and run:
   ```bash
   cd apps/mobile
   ```
   ```bash
   pnpm android
   ```
   Later runs only need `pnpm start` (Metro), with the dev build already installed.

What still needs a person, for the app and the web, is listed in [`docs/manual-tests/README.md`](docs/manual-tests/README.md).

Device-only checks for M0 (RTL, fonts, FTS5, PMTiles) are in [`docs/manual-tests/M0.md`](docs/manual-tests/M0.md).

---

## Layout
```
apps/api        Fastify + Prisma 7 + PostGIS. Providers live in src/providers (mock + real, chosen by env)
apps/admin      Next.js App Router + Tailwind, RTL, bundled Vazirmatn font
apps/web        Next.js, port 3001: public site and trip planner, /account for riders, /business for owners
apps/mobile     Expo SDK 58 + React Native, RTL forced natively, Vazirmatn embedded
packages/shared Persian digits/normalisation, Jalali dates, Iranian phone numbers, i18n, Zod schemas
packages/geo    distance/bearing/geometry helpers (pure TS, used by mobile and API)
packages/models fuel, difficulty, speed and weather models (pure TS, used by mobile and API)
packages/bff    sessions and SMS sign-in of the two Next.js apps
packages/webmap MapLibre GL JS on our own tiles, for the admin and the web
packages/ui     the design: tokens, icons, drawings, theme.css (docs/design/DESIGN.md)
infra/          docker-compose: PostGIS 16 + Redis 7 + versitygw (S3-compatible, D-032)
data/           OSM import (osm2pgsql) and offline pack pipeline (optional, see data/README.md)
docs/           plan, decisions, env reference, manual device checklists
```

## Data and licences
- Map data © OpenStreetMap contributors, ODbL. `pnpm db:seed` loads 85 real OSM places (D-037) and ten curated routes along OSM roads (D-054). Basemap tiles from Protomaps builds. Pipeline: `data/README.md`.
- Vazirmatn font © Saber Rastikerdar, SIL OFL 1.1 (`apps/*/…/OFL.txt`).
