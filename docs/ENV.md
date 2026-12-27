# Environment variables

All variables live in the repo-root `.env`. Copy it from `.env.example`.
The API validates them at boot (`apps/api/src/config.ts`) and refuses to start with a readable list of problems.

| Variable | Default | Used by | Notes |
|---|---|---|---|
| `NODE_ENV` | `development` | api | `production` refuses `NOTIFICATION_PROVIDER=mock` (it would log OTP codes) |
| `API_PORT` / `API_HOST` | `4000` / `127.0.0.1` | api | Use `0.0.0.0` to reach the API from a phone on your LAN |
| `LOG_LEVEL` | `info` | api | pino levels |
| `CORS_ORIGINS` | `http://localhost:3000` | api | comma-separated |
| `DATABASE_URL` | — (**required**) | api, prisma | PostGIS; matches `infra/docker-compose.yml` |
| `REDIS_URL` | `redis://localhost:6379` | api | |
| `TILE_PROVIDER` | `mock` | api | `mock` (empty pack list) \| `pmtiles` (reads `packs/catalog.json` from storage, written by `pack:build`; D-035) |
| `GEOCODING_PROVIDER` | `mock` | api | `mock` \| `neshan` — `neshan` requires `NESHAN_API_KEY` |
| `ROUTING_PROVIDER` | `mock` | api | `mock` \| `neshan` — `neshan` requires `NESHAN_API_KEY` |
| `ELEVATION_PROVIDER` | `mock` | api | `mock` \| `open-meteo` |
| `ROAD_ATTRIBUTES_PROVIDER` | `mock` | api | `mock` (every road unknown) \| `postgis-osm` (needs no key; set in `.env.example`). It only knows regions whose roads were imported with `data/osm/import.sh`; elsewhere it answers "unknown" |
| `WEATHER_PROVIDER` | `mock` | api | `mock` \| `open-meteo`. **Free tier: non-commercial only (pre-launch blocker)** |
| `NOTIFICATION_PROVIDER` | `mock` | api | `mock` \| `kavenegar` (M1) — `kavenegar` requires `KAVENEGAR_API_KEY` |
| `ADS_PROVIDER` | `mock` | api | `mock` (sample ads that say so; refused in production) \| `none` (only ads sold directly). A real network comes after the privacy review (D-056) |
| `PAYMENT_PROVIDER` | `mock` | api | `mock` (a page that says no money moves; refused in production) \| `none` (nothing can be bought). Zarinpal comes later (D-061) |
| `STORAGE_PROVIDER` | `local` | api | `local` \| `s3` (versitygw in dev, ArvanCloud in production; run `pnpm --filter @ride/api storage:init` once) |
| `MOCK_WEATHER_SCENARIO` | `fair` | api | `fair` \| `windy` \| `storm` — demo the weather alert UI |
| `LOCAL_STORAGE_DIR` | `storage` | api | relative to `apps/api` |
| `NESHAN_API_KEY` | empty | api, `providers:check` | **secret**, env only. The manual workflow "Providers check (live)" reads the repository secret of the same name; no other CI job uses it |
| `KAVENEGAR_API_KEY` / `KAVENEGAR_OTP_TEMPLATE` | empty | api | secret / template name |
| `OPEN_METEO_BASE_URL` | `https://api.open-meteo.com` | api | point at a self-hosted instance later |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | dev values in `.env.example` (local versitygw on :7070) | api | required when `STORAGE_PROVIDER=s3`; the secret is **secret**, and production refuses the `dev_only` value |
| `JOB_WORKER` | `true` | api | run the background job worker (photo thumbnails) in this API process; set `false` on extra replicas or in tests |
| `PMTILES_BIN` | `pmtiles` | `pack:build`, data itest | path or name of the go-pmtiles binary (`go install github.com/protomaps/go-pmtiles@v1.31.2` installs it as `go-pmtiles`) |
| `REQUIRE_DATA_TOOLS` | unset | data itest | `1` = fail instead of skipping when osm2pgsql/psql/pmtiles are missing (always on in CI) |
| `JWT_SECRET` | dev value in `.env.example` | api | **secret**, ≥32 chars; production refuses values containing `dev_only`/`change_me` |
| `OTP_PEPPER` | dev value in `.env.example` | api | **secret**, ≥32 chars, must differ from `JWT_SECRET`; HMAC key for stored OTP hashes |
| `ACCESS_TOKEN_TTL_S` | `900` | api | access JWT lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | api | refresh token lifetime (rotated on each use) |
| `OTP_TTL_S` | `120` | api | OTP code lifetime |
| `TRUST_PROXY` | `false` | api | `true` behind ArvanCloud CDN / a reverse proxy, so per-IP limits see the real client IP |
| `HAZARD_CHECKPOINT_ENABLED` | `false` | api | D-011 — keep `false` in v1 |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | admin | read at build/dev time |
| `API_URL` | falls back to `NEXT_PUBLIC_API_URL` | admin | server-side API base for the BFF (useful when the admin reaches the API on an internal address) |
| `WEB_URL` | empty | api | address of the public web. Set: `<API>/t/<slug>` redirects there. Empty: the API shows its own plain page |
| `WEB_API_KEY` | empty | api, web | **secret**, ≥32 chars, the same value in both. Lets the web say for which visitor it asks, so limits count visitors (D-058). Production refuses `WEB_URL` without it |

**Public web**: put these in `apps/web/.env.local` (Next doesn't read the root `.env`). In development none is needed.

| Variable | Default | Notes |
|---|---|---|
| `API_URL` | `http://localhost:4000` | the API, reached by the server only |
| `API_PUBLIC_URL` | `API_URL` | the API as a browser reaches it, for the link to `/account/delete`. Set it when `API_URL` is an internal address |
| `SITE_URL` | `http://localhost:3001` | public address: canonical links, sitemap, previews. Without `https://` the site tells search engines to stay out |
| `WEB_API_KEY` | empty | as above |
| `WEB_PROXY_HOPS` | `1` | how many proxies of ours stand in front and add to `x-forwarded-for`. Too high lets visitors invent their address; the web must not be reachable around the proxy |

**Mobile-only (spike, optional)**: put these in `apps/mobile/.env` (Expo reads `EXPO_PUBLIC_*`):

| Variable | Notes |
|---|---|
| `EXPO_PUBLIC_API_URL` | API base; default `http://10.0.2.2:4000` (Android emulator → host). Use `http://<LAN-IP>:4000` on a phone |
| `EXPO_PUBLIC_SPIKE_PMTILES_PATH` | Absolute path of a `.pmtiles` file on the device for the check screen. Default: `spike.pmtiles` in the app's files folder (see `docs/manual-tests/M0.md`) |

Setting a real provider whose adapter doesn't exist yet makes the API exit at boot with `ProviderNotImplementedError … (planned in Mx)`. This is intentional: the API fails at boot instead of in the middle of a request.
