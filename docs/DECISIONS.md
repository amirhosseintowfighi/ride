# Decisions

Format: **D-nnn: title.** Then the decision, the reason, and its status. Newest decisions go at the bottom. When a decision changes, add a new entry that supersedes the old one; don't edit the old one.

---

**D-001: Fastify over NestJS** (accepted, M0)
Less magic, fast startup, and Zod schemas give request validation and OpenAPI from one source (`fastify-type-provider-zod`).

**D-002: Neshan for geocoding + routing** (provisional)
Neshan gets the first real adapter; Map.ir is the alternative. I couldn't check this against Neshan's current API docs in M0, because this cloud session blocks Neshan's hosts (see D-016). Before writing the adapter in M2/M3, check that the docs match what PLAN §2.2 assumes: alternatives, a motorcycle vehicle type, and search/reverse.

**D-003: Android-first** (accepted by owner)
iOS must compile but isn't release-tested in v1.

**D-004: Offline packs are predefined province packs with exact byte sizes** (accepted)
Custom bbox packs come later. `TileProvider.listPacks()` never estimates sizes: the size comes from the built file.

**D-005: Admin auth reuses phone OTP; roles live on `User`** (accepted)
There's no separate password store.

**D-006: OSM Iran extract is imported into PostGIS** (accepted by owner, ODbL)
It's the source for road attributes, fuel/medical POIs and settlements. Attribution is shown in the app's About screen and on the map.

**D-007: Hazard "voice input" = big icons + an optional recorded voice note** (accepted)
There's no Persian speech-to-text, because no reliable offline Persian STT exists.

**D-008: Hazards are visible immediately; other user content waits for approval** (accepted)

**D-009: آزادراه (motorway) is excluded in every profile; "avoid highways" means بزرگراه (trunk)** (confirmed by owner)
`RouteRequest.avoidMotorway` has the literal type `true`, so it can't be switched off by mistake.

**D-010: SOS SMS opens the OS composer prefilled; it's never sent silently** (accepted)

**D-011: The checkpoint hazard is behind `HAZARD_CHECKPOINT_ENABLED`, default `false`, and isn't shipped in v1** (confirmed by owner)

**D-012: No fuel prices in v1** (accepted)
A station's fuel types stay unknown unless an admin has verified them.

**D-013: No new routes offline in v1** (accepted by owner)
Off-route handling while offline is return-to-route guidance with an explicit message. Legs that couldn't be planned go into `PlannedTrip.pendingLegs` and are planned automatically once the phone is online. `RoutingProvider.capabilities().offline` is the hook for a future on-device Valhalla adapter.

**D-014: Hosting is an Iranian DC (ArvanCloud); foreign assets are mirrored** (accepted by owner)
Admin fonts are bundled with `next/font/local`, mobile fonts are embedded by the expo-font plugin, and the Swagger UI is served from the npm package. PMTiles, the OSM extract and voice clips will be mirrored to our own storage (M2/M4). The Open-Meteo commercial plan or self-hosting is a pre-launch blocker.

**D-015: Iran time is a fixed UTC+03:30** (M0)
Iran abolished DST in 2022. We compute Jalali dates from a fixed offset rather than `Intl` time zones, because Hermes' Intl/tz data isn't consistent across Android builds. If Iran reintroduces DST, change the offset logic in `packages/shared/src/jalali.ts`.

**D-016: Network-dependent M0 checks were deferred** (M0)
This cloud development session's network policy refused `api.neshan.org`, `build.protomaps.com`, `download.geofabrik.de` and `api.open-meteo.com`. So in M0 I couldn't verify the Neshan docs, download a PMTiles sample or download the OSM extract. All real providers except local storage are explicit stubs that fail at boot with `ProviderNotImplementedError (planned Mx)`. Each gets a real implementation in the milestone that first needs it, and the shared contract suite covers it there.

**D-017: Toolchain versions** (M0)

- Node: **22 LTS (≥22.12)** instead of the planned 24. Both are LTS, and 22 is what the dev container has. No 24-only features are used.
- TypeScript: **6.0**, because `typescript-eslint` 8.x supports `<6.1`. TS 7 (native) can come once the linter supports it.
- Prisma: **7.10.1**, the last stable release. npm's `latest` tag points to an 8.0 RC. Prisma 7 needs `prisma.config.ts` and a driver adapter (`@prisma/adapter-pg` + `pg`).
- Mobile tests use **Jest via `jest-expo`**, because React Native Testing Library needs Jest. Packages and the API use Vitest.
- Expo SDK 58, React Native 0.88, `@maplibre/maplibre-react-native` 11.5, `@op-engineering/op-sqlite` 19 (FTS5 + R*Tree enabled via `package.json`).
- One root `eslint.config.mjs` and `tsconfig.base.json` replace the planned `packages/config`, which avoids a package that holds only config.

**D-018: Dev-only tooling added beyond PLAN §9** (M0, flag for owner)

- `tsx`: runs the TS API in dev.
- `pino-pretty`: readable dev logs.
- `test-renderer` and `@react-native/jest-preset`: required peers of RNTL 14 and jest-expo.
- `expo-dev-client` and `expo-localization`: Expo first-party. `expo-localization` supplies the native `supportsRTL`/`forcesRTL` switch, so RTL applies from the first frame.

None of these ship in the API's runtime path except `expo-localization`, which is part of the mobile app.

**D-019: PostGIS columns are nullable at the Prisma level** (M0)
Prisma can't write `Unsupported` geometry types and refuses `create` when they're required. Geo writes go through raw SQL helpers. Integrity rules Prisma can't express live as `CHECK` constraints in the migration, for example: premium place ⇒ non-empty tested note, stars between 1 and 5, difficulty between 1 and 10.

**D-020: The local Postgres image drops the extra PostGIS extensions** (M0)
`postgis/postgis` also installs the topology and tiger extensions, which make `prisma migrate dev` report drift. `infra/postgres/20_drop_extra_extensions.sql` removes them on first start. The initial migration was produced with `prisma migrate diff` and then extended with hand-written CHECK constraints. `migrate dev` reports no drift afterwards (verified).

**D-021: Android application id `app.rekab.ride` and working name «رکاب» are placeholders** (M0)
Change them before the first store upload. They're hard to change afterwards.

**D-022: Dev-only code refuses to boot in production** (M1)
Config validation fails at boot when `NODE_ENV=production` and any of these is set:

- a `mock` provider, except `PAYMENT_PROVIDER=mock` with `MOCK_PAYMENT_MODE=fail`;
- a secret containing `dev_only` or `change_me`;
- `JWT_SECRET` equal to `OTP_PEPPER`.

`MockNotificationProvider` and the `/dev/otp` routes also call `assertNotProduction` in their constructor or registration, so they fail even if config validation is bypassed. Tests cover all three paths.

**D-023: OTP and session limits** (M1)

- OTP: 6 digits from `crypto.randomInt`, stored as HMAC-SHA256(pepper, phone‖code), TTL 120 s, 5 attempts per code, single use.
- Rate limits (Redis fixed windows): one code per 60 s per phone, 5 per hour per phone, 20 requests per hour per IP, 60 verifies per hour per IP.
- Access JWT: 15 min.
- Refresh token: opaque, 30 days, stored as SHA-256, rotated on every use. Reusing an old token revokes its whole family.
- Role and status are read from the DB on every request, so bans and demotions apply immediately.
- `TRUST_PROXY=true` is needed behind ArvanCloud's CDN for per-IP limits to work.

**D-024: RBAC is a permission table** (M1)
In `apps/api/src/auth/rbac.ts`, `superadmin` implicitly has every permission. `editor` has `admin:access` and `catalog:write`. `moderator` has `admin:access` and `content:moderate`, so moderators see the catalog read-only. The first superadmin is created with the `user:role` CLI, which also writes an audit entry.

**D-025: The admin panel is a BFF with httpOnly cookies** (M1)
Next.js server actions and Server Components call the API and keep tokens in `httpOnly`, `SameSite=Lax` cookies (`Secure` in production). No token reaches browser JS. Server Components that get a 401 bounce through `/session/refresh`.

**D-026: The mobile navigator is a minimal zustand stack** (M1; **superseded by D-030**)
M1 has seven simple screens, so a tiny stack in `apps/mobile/src/nav/store.ts` (Android back pops) avoids a navigation dependency. The M2 map and ride screens need a real navigator. I propose **React Navigation 7 (native-stack)** or **expo-router**, and I'll ask before adding either.

**D-027: Dependencies added in M1** (approved by owner)

- `fastify-plugin` (api): official Fastify helper.
- `server-only` (admin): build-time guard that keeps session code out of client bundles.
- `expo-secure-store` (mobile): Expo first-party Keystore storage for the refresh token **only**. The access token stays in memory (approved).
- `zustand` and `@tanstack/react-query` (mobile): both in the approved stack.

**D-028: Catalog spec citations** (M1)
Each seeded model cites a manufacturer spec page or brochure. The one exception is the R 1250 GS tank volume, which comes from a secondary source and is flagged in its notes. `massIncludesFuel` records whether the quoted mass includes fuel: KTM quotes mass without fuel. CdA, Crr and drivetrain efficiency are labelled engineering estimates (`paramSource: estimate`), not measurements.

**D-029: A stored session survives being offline** (post-M1, owner requirement for v1)
With a stored refresh token, an offline launch goes to limited offline mode, never to sign-in. Only a 401/403 from `/auth/refresh` ends the session. A network failure or 5xx keeps the rider in offline mode. While offline, the app retries every 30 s and on returning to the foreground, and reconciles when it gets through. The outbox is kept even if the session is rejected. Full design: `docs/OFFLINE-SESSION.md`.

**D-030: Mobile navigation is expo-router** (supersedes D-026, owner decision)
Reasons: deep links (trip, route and ride share slugs, later convoy join codes), typed routes, and it's the Expo default. The hand-rolled zustand stack is deleted; zustand now holds only the session state.

- Routes live in `apps/mobile/src/app`. The `(auth)` group has `sign-in` and `verify`, with `anchor: 'sign-in'`. The `(app)` group has home, `profile`, `garage`, `garage/new` and `garage/[id]`. `spike` (the M0 device spike) is unguarded and linked from sign-in, so the spike needs no account or API.
- `Stack.Protected` guards each group by session state, so a deep link while signed out lands on sign-in.
- Typed routes: `pnpm --filter @ride/mobile generate` (`scripts/typed-routes.mjs`) writes `.expo/types/router.d.ts` without Metro, and `tsc` checks every href against the real route files. Verified: an unknown path fails typecheck.
- Tests render the real route tree with `expo-router/testing-library`.
- Dependencies (approved): `expo-router`, `expo-linking`, `react-native-screens`, `react-native-safe-area-context`. Also `expo-constants`, a required peer of `expo-router` and Expo first-party (flag for owner).

**D-031: Jest timeouts** (post-M1)
The global `testTimeout` is 10 s. The M1 CI timeout came from the first test in `screens.test.tsx`: the tests themselves take 20–200 ms, but the first render lazily requires and Babel-transforms expo-router, react-navigation and the screens. That took about 1.5 s locally and more than 5 s on a cold 2-core runner. A `beforeAll` warm-up in that file pays the cost once, with a 30 s limit for that hook only, so every test still runs under 10 s.

**D-032: S3-compatible dev storage is versitygw, not MinIO** (M2a)
The `minio/minio` image is no longer on Docker Hub, and MinIO's repo has had no commits since February 2026. `infra/docker-compose.yml` and CI run `versity/versitygw:v1.12.0` (Apache-2.0, POSIX backend) on port 7070. The S3 contract test runs against it. Production targets ArvanCloud Object Storage with the same `S3StorageProvider` (path-style, `S3_*` env). Local dev still defaults to `STORAGE_PROVIDER=local`, so the quick start needs no bucket.

**D-033: Place photos are re-encoded and stripped of EXIF/GPS on upload** (M2a)
Each upload (JPEG/PNG/WebP/AVIF, ≤ 10 MB) is decoded by `sharp`, auto-rotated, resized to ≤ 2048 px and re-encoded as JPEG. sharp drops all metadata by default, so camera, GPS and EXIF data never reach storage; an integration test checks this. A DB-backed job (`photo.thumbnails`) writes 320 px and 1024 px WebP renditions. Photos start `pending`. Riders see a photo only once a moderator approves it, and a rejection needs a reason (DB CHECK).

**D-034: OSM import rules** (M2a)
`data/osm/import.sh` (osm2pgsql flex + `merge.sql`) is idempotent.

- Provinces: `admin_level=4` relations with `ISO3166-2=IR-*`, keyed `ir-NN`.
- Settlements: city, town, village and hamlet nodes.
- Roads: drivable classes. Surface is normalised to paved/unpaved/unknown.
- `motorcycleBanned` is set for motorways (آزادراه; motorcycles are banned there, D-009) and for `motorcycle=no`.
- POIs: named only, mapped to our categories the same way in `ride.lua` and in the seed.
- Fuel stations get **empty** fuel types (unknown, D-012).
- An admin edit turns an OSM row into `source=admin`. The import then never overwrites it, and `osmId` is kept for attribution.

**D-035: Offline packs** (M2a; device side is M2b)
One pack per province holds two files, both with exact byte sizes and sha256:

- `tiles.pmtiles`: z0–14, cut from the Protomaps daily planet build with `pmtiles extract --region=<province boundary>`.
- `index.sqlite`: public place fields plus settlements, and an FTS5 `search` table over `normalizeFa(names)`. The app must query it with `ftsPrefixQuery` from `@ride/shared`.

How versions are published and served:

- The pack's sha256 is the sha256 of the sorted `"<sha256>  <name>"` lines. Its version is `<YYYYMMDD>-<sha8>`, and keys are immutable: `packs/<region>/<version>/<file>`.
- `pack:build` uploads the files, switches the `OfflinePack` row in one transaction and rewrites `packs/catalog.json`.
- `PmtilesTileProvider` serves that catalogue at `GET /packs`. Files are served at `GET|HEAD /packs/:region/:version/:name` with `Range`, `If-Range` and `ETag` (= sha256) for resumable downloads. A superseded version answers 410, so the app re-reads the catalogue.
- In production an ArvanCloud CDN sits in front, and this route is its origin.

Not yet done:

- Old versions' objects are not deleted automatically. That is a manual clean-up for now.
- The map style, glyphs and sprites must be bundled in the app or mirrored on our storage (owner rule: no foreign runtime assets). That is M2b.

**D-036: Basemap source and mirroring** (M2a)
Tiles come from Protomaps' public daily builds (`https://build.protomaps.com/<YYYYMMDD>.pmtiles`, ODbL data). `pack:build` reads one with HTTP range requests, so the planet file is never downloaded whole.

- Verified here: a Rasht z15 bbox is about 2.9 MB in 5 s, and the CI fixture is a 4-tile z9–10 cut.
- For production, mirror the chosen build into our own storage and pass `--basemap <our URL>`, so the build does not depend on a foreign host.
- `build-metadata.protomaps.dev` (the list of builds) is blocked from this environment, so the build id is passed explicitly with `--build`.

**D-037: The seeded places are real OSM features read from the Protomaps basemap** (M2a; verified)
The Iran `.pbf` could not be fetched from the build environment (later attempts and what worked instead: D-040). Geofabrik fails with a reset, and the agent proxy reports `ws_closed_mid_exchange` (its tunnel to the egress proxy closes). That is a problem on our network path, not at Geofabrik; earlier notes blamed the remote end, which was wrong. `download.openstreetmap.fr` has no Iran extract, only the whole of Asia.

Instead, 85 named POIs were read from the `pois` layer of Protomaps build 20261220 (z15) for five areas: Rasht, Fuman, Masuleh, Ramsar and Chalus.

- Mix: 27 fuel, 23 hospitals, 11 repair, 14 lodging, 5 camps, 5 attractions.
- OSM ids are decoded from the tile feature ids, `(type << 44) | id`, per `protomaps/basemaps` `FeatureId.java` (commit 42ffaaa).
- Rows are `source=osm`, `verified=false`, and fuel types are empty.
- **Verified 2026-12-21** with `pnpm --filter @ride/api seed:verify` (`data/osm/verify-seed.mts`) against `api.openstreetmap.org`:
  - all 85 elements exist and are visible;
  - every category matches the `ride.lua` rules;
  - every node is within 25 m of the seed point;
  - 4 fuel-station names had lost their Latin "CNG" in the tiles (e.g. «جایگاه» instead of «جایگاه CNG») and were corrected to the OSM name. None were dropped.
- Re-run the check before a release. It's read-only, takes 3 batched requests, and is not in CI because it depends on live data.
- Running `import.sh` on a real extract updates the same rows by `osmId`.
- No rows are curated `source: seed` attractions yet: we don't invent them.

**D-038: Old pack versions are not cleaned up yet** (deferred, owner decision)
`pack:build` writes each version under an immutable prefix, `packs/<region>/<version>/`, and the catalogue points only at the newest one. Older versions answer 410 through the API, but their objects stay in storage. **TODO before launch:** a clean-up job that deletes a region's superseded versions after a grace period (proposal: 30 days, so downloads already in progress and CDN caches can finish), never the published version, with audit and a dry-run mode. Until then, delete old prefixes by hand if storage cost matters.

**D-039: One branch and one pull request per milestone slice** (owner decision, from M2b on)
Each slice (e.g. M2b, M3a) gets its own `claude/<slice>-…` branch and pull request into `main`. `main` was created at 02ac18d, the accepted M1 state. amirhosseintowfighi/ride#1 holds the post-M1 work and M2a.

**D-040: The Gilan pack is a rectangle built from basemap tiles alone** (owner-ordered fallback, 2026-12-21)
With no Iran extract, three routes were tried in the owner's order:

| Route                                         | Result                                                                |
| --------------------------------------------- | --------------------------------------------------------------------- |
| a. Resumable `curl -C -` loop on Geofabrik    | Failed: 57 attempts in 8 minutes, 0 bytes, every one reset at connect |
| b. Overpass, one 0.25° settlements-only query | Failed: 6 attempts, all reset at connect, so smaller tiles can't help |
| c. Protomaps range requests                   | **Works**: tiles in 10 s, settlements in 12 s                         |

`data/osm/import-area.sh` reads settlements out of the basemap's `places` layer with GDAL and `pack:build` does the rest. What to know about such a pack:

- **It is not the province. A true province boundary requires the Iran extract** (`import.sh` on an Iran `.osm.pbf`), which this container can't download. The region key is `gilan-bbox`, the name «محدوده‌ی آزمایشی: گیلان و اطراف», and it includes parts of neighbouring provinces. `Province.osmRelationId` is null for areas, `ir-NN` keys are refused, and `--all` skips areas.
- **The app says so.** Every pack carries `coverage` (`province` or `area`, taken from whether the region has an OSM boundary) with a Persian coverage note and source note. The download screen shows both before the download button; for a rectangle the note is highlighted.
- **Populations:** Protomaps writes a filler (5000 city, 10000 town, 2000 village, 200 hamlet) when OSM has none. We store those as unknown.
- **Places** are only the verified seed (D-037), not every POI in the area. **Roads are not imported either**, so surfaces and route preferences are unknown there (D-045).
- Pack settlements are now selected by geometry, not `provinceKey`. Rows from a full import are never overwritten by tile data.
- Spot check: 9 settlements (including رشت and ماسوله) were read one by one from the OSM API; id, name, kind, population and position all matched.
- GDAL 3.8 can't read multi-zoom extracts ("Non increasing tile_id", though `pmtiles verify` passes), so the script cuts a single zoom first.

When a real extract is available, run `import.sh`, build the real province pack, and unpublish `gilan-bbox`.

**D-041: How packs work on the phone** (M2b)

- **Download:** 1 MB `Range` requests appended to a file, so the file's size is the whole resume state. It survives a killed app, which `expo-file-system`'s own `DownloadTask` does not (its pause state lives in memory). Only `206` answers are written. A pack counts as installed only after both files match their sha256 and `pack.json` is written; an update replaces the old version only at that point.
- **SHA-256 is native** (`apps/mobile/modules/file-hash`, a small local Expo module: `MessageDigest` in Kotlin, CryptoKit in Swift), because `expo-file-system` offers only MD5. Measured on the real 17,029,130-byte pack on three CI emulators: **0.24, 0.24 and 0.27 s**. The plain JS version it replaced took 8.0, 9.8 and 13.5 s, over the owner's 10 s limit on one of them, and was deleted. The Swift half has never been compiled.
- **Downloads run only while the app is open.** Background downloading would need a native service. Leaving the app costs at most the current 1 MB.
- **Index layout v2** adds `categories`, so filters have Persian names offline. The queries live in `@ride/shared` (`packIndex.ts`): the API tests run them on a real built file, the app on op-sqlite, read-only. A pack with another layout version is reported, not guessed at.
- **Map:** the style reads only the pack file and bundled glyphs made from Vazirmatn (`assets/map`), so nothing is fetched at run time. All 256 blocks of the font are shipped (about 740 KB), because one label in an unshipped block is an error for its whole tile; names in Azerbaijani near Astara triggered it. The config plugin copies the glyphs for Android only: iOS still compiles, but its map would have no labels until the files are added to the Xcode project (not built or tested; Android first, D-003). One pack is shown at a time: the rider's choice, else the first. The OSM attribution is always on screen.
- **Location** uses MapLibre's own manager and asks for permission only when the rider taps «موقعیت من». Background location is M5.
- `expo-file-system` was approved in PLAN §9. No other dependency was added.
- **Offline account:** the last known profile and garage are kept in `app.db` (op-sqlite) and wiped on sign-out.

**D-042: Device checks run on an Android emulator in GitHub Actions** (owner request, 2026-12-22)
`.github/workflows/android-emulator.yml` builds the dev client, then runs `apps/mobile/scripts/emulator-check.sh` on three fresh emulators (Android 14, x86_64) at once. Results are in `docs/manual-tests/M0.md`. What it took, on a private-repo runner (2 cores, 8 GB):

- **Disk:** the emulator needs 7.4 GB free and the runner has about 6, so unused toolchains are deleted first. Before that, 5 of 6 emulators never started.
- **System image:** plain AOSP. With `google_apis`, "System UI isn't responding" covered the app in the run whose screen we logged.
- **Dev menu:** it opens over the app unless the launch link has `__expo_disable_auto_launch=1`.
- **Graphics:** `swiftshader_indirect` draws no map labels and no dashed lines, although MapLibre reports the labels as rendered. `swangle_indirect` draws both. So the check also counts label-coloured pixels in the screenshot.
- **Cost:** about 19 minutes when native inputs change; otherwise the APK comes from a cache and a run takes about 14 minutes on three runners, 4 of them for the data.
- **The real screens** (`emulator-screens.sh`) run after the engine checks, with the real API and the real Gilan rectangle: sign-in with a mock OTP, onboarding, pack list, download, checksum, then everything else without network or API. adb can't type Persian, so search is opened with a link (`rekab://map?q=…`); **typing on a Persian keyboard is not covered**.
- **What it caught,** all fixed and tested:
  - Packs were marked installed with an asynchronous write, so a finished download could be missing from the list.
  - The last button of long screens and the map's bottom buttons sat partly under Android's navigation bar, so a tap could leave the app. The root layout now ends above it.
  - The missing font blocks (D-041). The run now fails on any error MapLibre logs.
  - Three search results all read «ماسوله». Each now says what it is.
  - Seven notices pushed distance, time and difficulty off the first screen of a plan. Now only the safety notices come first.
  - Scrolled text ran through the clock and the battery. A plain strip now lies behind them. The layout check can't see this one; it was found by looking at the pictures.

It can't answer for speed, real GPU drivers, GPS, SMS, crash detection or manufacturers' battery killers. Those stay manual (M5).

**D-043: Fuel and difficulty models** (M3a, `packages/models`)
Follows PLAN §4–5, with these choices:

- **What ±15 % means:** the plan's parameter bounds are read as two standard deviations, which gives ranges about 25–35 % wide before calibration. The seed is fixed, so a trip always shows the same numbers.
- **Wind error** is an average along the whole trip: 0.7 m/s with a forecast, 1.5 m/s without (a typical 3 m/s wind at rider height, any direction).
- **Never less than idling:** downhill and braking give no fuel back.
- **Reserve, range and stops use the P90 curve.** It is one simulated ride, not a P90 per kilometre.
- **Fuel stops** use a shortest path over the stations (fewest stops, then least detour) instead of the plan's "farthest reachable" greedy, which picks wrong when a far station has a long detour. Checked against brute force on 300 random routes.
- **Calibrated** needs 2 full-to-full intervals and 300 km.
- **Difficulty:** a missing input is left out, the other weights are scaled up, and it is listed as «نامشخص». Unknown never makes a route look easy.
- **All thresholds, weights and class speeds are our own heuristics.** They are written as tables in the code and not derived from data. Real rides have to confirm them (M5).
- The tests were checked by breaking the models on purpose: 39 single-line faults, all caught.

**D-044: Trip planning** (M3a)

- **Our own riding time**, from road class, surface, bends and the rider's cruising speed. The provider's car time is not shown.
- **Elevation** is sampled every 200 m or more (up to 1,000 points), and grades are capped at 18 % because bridges and tunnels confuse height models.
- **If elevation or weather fails,** the plan is still made, without it, and says so. If routing fails there is no plan.
- **Mock parts are labelled** in the plan itself (`mock_geometry`, `mock_elevation`, `mock_weather`), so the app and the share page always show it.
- **Detours** to fuel stations are straight line × 1.4, labelled «تخمینی». Stations verified to sell no petrol are skipped; an unknown fuel type is shown as unknown.
- **Saving** stores the plan the server made (kept 24 hours in Redis under the rider's id), never one sent by the phone. The phone keeps the whole plan as a file and can re-plan fuel stops offline.
- **Share link** `/t/<slug>`: a page without scripts or outside assets. It leaves out rider, bike, fuel, weather and departure time. It does show where the route starts and ends; the app says so before sharing. The rider can turn it off.
- `react-native-svg` (approved in PLAN §9) draws the elevation chart.

**D-045: Where road attributes exist** (M3a, owner request)
`RoadSegment` is only filled by a full OSM import. `Province.roadsImportedAt` records for which regions that happened, and every plan lists them.

| Region                          | Road attributes                                               |
| ------------------------------- | ------------------------------------------------------------- |
| `ir-99` (test fixture, CI only) | yes, 3 roads                                                  |
| `gilan-bbox` (rectangle, D-040) | **no**: it was cut from basemap tiles, which don't carry them |
| Everywhere else in Iran         | no, until an Iran extract is imported                         |

So today **no real region has road attributes**. Where under 80 % of a route has them, surface and «بدون بزرگراه» preferences are not applied and the app says «ترجیح اعمال نشد» with the regions that do have data. «جاده‌ی پیچ‌دار» still works, because bends come from the route line. A route on آزادراه can only be recognised where road data exists.

- **Matching:** each 50 m step takes the road closest to both its ends, within 25 m, so roads that only cross the route are ignored.
- **Untagged surface** counts as asphalt on trunk, primary and secondary roads, and as unknown on smaller ones.

**D-046: Real routing, search, weather and elevation** (M3b; answers the doc check left open in D-002)
**What Neshan's documentation says.** `platform.neshan.org` and `api.neshan.org` drop every connection from the development container, so the pages were read through a search engine's copy on 2026-12-23, not directly. Pages: [routing](https://platform.neshan.org/docs/api/routing-category/routing/), [search](https://platform.neshan.org/api/search/), [reverse geocoding](https://platform.neshan.org/docs/api/search-category/reverse-geocoding).

| Question                                   | Answer                                   |
| ------------------------------------------ | ---------------------------------------- |
| Motorcycle profile                         | **Yes**: `type` is `car` or `motorcycle` |
| Alternatives                               | **Yes**: `alternative=true`              |
| Avoid آزادراه, بزرگراه or unpaved          | **No option**                            |
| Does the motorcycle profile avoid آزادراه? | Not stated                               |
| Most via points                            | Not stated                               |

**What we do about it**

- **Motorcycle first.** If the service refuses the parameters (400), the car profile is asked once and the plan says «مسیر برای خودرو حساب شده».
- **آزادراه:** a route is dropped when our road data says so, or when 300 m or more of it runs on roads Neshan itself names «آزادراه». If the road data covers less than 80 % of the route, the plan warns that nobody could check. This also drops service roads named after a motorway, which is the safe side.
- **«بدون بزرگراه» and «بدون خاکی»** only re-rank alternatives, and only where we have road data (D-045).
- **Turn angles** are measured from the route line. Neshan only gives words like "slight right".
- **Not verified live.** The adapters are tested against stand-ins built from the documented format. The search answer's fields come from an SDK page, so they are the least certain. Someone with a key and a network that reaches Neshan has to run `pnpm --filter @ride/api providers:check --save` before we rely on them. It checks search, reverse and routing once, reports motorcycle, alternatives, آزادراه and response times, and saves the real answers as fixtures. The manual workflow `providers-check.yml` does the same, but GitHub only offers it once the file is on the default branch.

**Open-Meteo**

- **Weather** was checked against one real answer (recorded in the tests). Rain, its probability and gusts describe the hour before their timestamp, so they are read from the next one. Plans more than 15 days ahead get no forecast instead of a guess.
- **Elevation** is written from the documentation. Every live call from the container hit the free tier's daily limit, which is counted per address, so no real elevation answer has been seen yet. One more call on 2026-12-24 at 00:05 UTC, after the limit had reset, ended with a connection reset and no answer. There is no fixture, and the elevation adapter stays **unverified live**.
- A long route costs up to 10 elevation calls (100 points each) and 1 weather call with many points. The free tier is for development only (R4).

**Online place search** (`GET /geocode`) is asked unless the map on the phone has a place with exactly that name, and after typing pauses. Its results come below the phone's own. (Before, any loose match on the phone hid it: with the Gilan pack «تهران» found only «ماشک تهرانچی».) It is limited to 30 searches a minute per rider.

**Credits:** the plan and the share page name Neshan, Open-Meteo, Copernicus and OpenStreetMap when their data is used. Neshan's exact terms of use still have to be read before launch.

**D-047: Turn-by-turn navigation** (M4a, `packages/nav`)

- **All rules are in one package without phone or network code.** It takes GPS fixes and gives back what to show, what to say and when to ask for a new route. The unit tests and the emulator replay the same ride (`fixtures/replay.json`).
- **When it speaks:** 2 km and 500 m ahead from 80 km/h, 1 km and 200 m from 40 km/h, 500 m and 200 m below that, and at the turn 4 seconds ahead (30 to 120 m). A distance is only said while it is true to a quarter. Turns up to 150 m apart are said together.
- **No guesses:** a roundabout without an exit number, a turn without an angle and an unknown maneuver all say «مسیر را روی نقشه ببینید».
- **Off the route** is more than 40 m for more than 5 s (PLAN), or more than 10 s against its direction. Back is within 25 m for 2 s. Vague fixes need more distance, and a standing bike never leaves the route.
- **A new route** comes from its own light endpoint, `POST /trips/reroute`: only routing, so a wrong turn doesn't spend weather and elevation calls. It uses the planner's own آزادراه check and preferences. Failed requests are repeated after 15, 30, 60 and then every 120 s.
- **Offline** it says «مسیریابی جدید آفلاین در دسترس نیست» once, then direction and straight-line distance to the route every 30 s. When the network returns it asks by itself.
- **Voice** is recordings, then the phone's Persian voice, then text only. A line uses recordings only when all its parts exist. A Persian voice is always chosen by name: asked for a missing language (or for `fa-IR`), Android reads the text with another language's voice.
- **On the CI emulator nothing is spoken.** That Android 14 image has no text-to-speech engine at all: no voices, no languages, and a request to speak Persian ends in an error after about 1.2 seconds. The app then shows text only. This says nothing about real phones.
- **Recordings** are played with `expo-audio` (approved by the owner on 2026-12-24; the earlier choice `expo-av` ends at Expo SDK 54 and this app is on 58). All parts of a line play as one list, music gets quieter meanwhile, and a broken file doesn't hold up the next line. The app asks for neither the microphone nor background playback. File names and script are done, so a recording needs no code change. None exist yet; the emulator plays two test tones instead.
- **The map follows the rider only after the first position.** Asked earlier, MapLibre logs an error on every start. The first emulator run found it.
- **Only while the app is open.** Navigation with the screen off comes with background tracking in M5.
- **M4b** (Neshan) has to settle: whether the service takes the rider's direction, so a new route doesn't start with a U-turn, and whether it gives roundabout exit numbers.

**D-048: Recording a ride** (M5a, `packages/ride`, `apps/mobile/modules/ride-tracker`)

- **Our own small native recorder, not `expo-location`.** On Android `expo-location` gets its positions from Google's location service, which many phones here don't have. The module uses Android's own GPS in a foreground service and adds no package. The iOS half is written but was **never compiled**.
- **The recorder only appends lines to a text file**, one per GPS fix, pause and end. All numbers come from reading that file in the app. So a killed app loses nothing, and a restart gives the same numbers. PLAN had SQLite; a file needs no database in the service.
- **Track points stay on the phone.** This answers the open storage question: no point goes to the server in M5, so `RideTrackPoint` stays empty. **Rides are not uploaded or backed up**: a lost phone or a sign-out loses them, and the app says so. Uploading can come with M6, if the owner wants it.
- **Standing or moving** has two limits: moving starts above 2 m/s, standing below 1 m/s, and in between nothing changes. A parked bike therefore collects no distance from GPS drift.
- **Auto-stop:** after more than 3 minutes of standing the ride ends at the moment the bike stopped. If it moves again within an hour, the same ride goes on without the break. After an hour it is saved by itself. Lost GPS is not standing.
- **After Android has killed the app** it restarts the recorder by itself, but from the background, where newer versions may refuse it or give it no GPS. So opening the app always starts the recorder again. Until then there can be a gap.
- **Gaps:** more than 15 seconds without a fix is counted as a straight line and reported on the saved ride. If the bike stood when the gap began, only the time the distance needs counts as riding. In the GPX it starts a new segment.
- **Climb** uses average heights over 100 m and ignores rises under 10 m. Android's GPS height is above the ellipsoid, so absolute heights can be some metres off; the climb isn't affected.
- **Accuracy** is tested on a simulated ride with GPS noise and one wild fix (`fixtures/make_reference.py`), not on a real recording: distance within 1 %, moving time and average within 2 %, top speed and climb within 8 %.
- **Fuel of a ride** counts 15 °C, no wind and asphalt, because the real conditions aren't known afterwards. The screen says so.

**D-049: GPX check.** The export is checked against `packages/ride/fixtures/gpx-1.1.xsd` with `xmllint`, in the unit tests and on the emulator. **That file is a transcription of GPX 1.1, not the official schema**, which couldn't be downloaded here. Saving the official `gpx.xsd` over it is the only step to use the original. As a second opinion, GDAL reads the same track back.

**D-050: Fill-ups and the personal factor**

- A fill-up is stored on the phone first and sent when there is a network, always with the same id.
- It carries what the phone recorded since the fill-up before, also for a ride that is still going on. Kilometres without a recording count as mixed riding: 45 % main road, 30 % slower road, 25 % town. That mix is an estimate.
- The rules are those of PLAN §4: two intervals and 300 km, factors outside 0.6 to 1.6 refused, pulled towards 1. Refused fill-ups stay in the list with the reason.

**D-051: SOS**

- The message has the coordinates in Latin digits, so they can be pasted into any map app. The screen shows them in Persian digits. There is no map link: it would make the SMS longer, and each extra part needs signal.
- The app fills in the SMS and the rider sends it (D-010). It doesn't know whether it was sent and doesn't claim so.
- The screen also has call buttons for 115 (emergency) and 112 (Red Crescent rescue). **Please confirm both numbers.**
- The safety notice comes once, before the first use, and its limits are repeated on the SOS screen.

**D-052: Crash detection and the battery guide** (M5b, **not verified on any phone**)

- **Crash detection is off by default** and labelled experimental. An alarm needs a hit above 3.5 g within 10 s of riding faster than 20 km/h, then 10 s without movement. It asks «تصادف کردی؟» for 30 s and then only opens the SOS screen (D-010).
- **It works only with the app on the screen**, because `expo-sensors` stops when the app is hidden. Watching with the screen off would need the sensor in the native recorder. That is worth building only after the limits have proved themselves on the road.
- `expo-sensors` asks for the "physical activity" permission, which the accelerometer doesn't need, so `app.json` removes it.
- **The battery guide** opens the phone's own settings pages. The app doesn't ask to be excluded from battery optimisation, since stores restrict that permission.

**D-053: CI after the repository became public** (owner, 2026-12-24)

- **Secret scan first:** all branches, pull requests and commit messages, 249 job logs. Nothing but development placeholders, which the production boot guard refuses (D-022), and invented phone numbers. From now on treat every log and artifact as public.
- **Two emulators per push:** one for the screens, one that records a ride and then navigates. `main` and manual runs use all seven. A new push to a branch cancels its older run.
- **The APK is built once** per set of native inputs and reused by later runs of any branch, as an artifact named after their hash. Only artifacts of this repository are accepted, because a fork could plant its own.
- Pull requests from this repository are checked by the push of their branch. Forks get the normal checks, not the emulators.

**D-054: Curated routes and reviews (M6a)** (2026-12-24)

- **Seed routes are real roads.** `apps/api/scripts/build-seed-routes.ts` follows OpenStreetMap roads (from the Protomaps tiles) between real towns. Motorways are excluded and one-way roads respected. A town in between only decides which road to take. If the road passes within 2 km of it, the line does not go to its centre, because that gave U-turns on divided roads. The result is `src/seed/routes.json`; seeding needs no network.
- **Left out: Shemshak–Dizin.** The top of that pass is a dirt track in OpenStreetMap. Ten routes remain. They have **no photos** and the app says that the team has not ridden them. The summaries name only towns and roads, nothing about the condition of a road.
- **Heights** come from AWS Terrain Tiles (public, no key), averaged and interpolated through tunnels and over bridges. For a line drawn or imported in the admin, the API asks the configured elevation provider. **Mock heights are never used**: the climb is then unknown, and the difficulty is computed without it.
- **Difficulty without season:** a curated route is not tied to a date, so season and weather are left out of its number. An editor can override the number; the app shows both.
- **Every change of a review goes back to the queue**, also after an approval, or an approved text could be swapped. A moderator's decision is valid only for the version they read. A refusal needs a reason, which the rider sees.
- **Public reviews show the display name or nothing**, never a phone number. One review per rider and subject.
- **«این مسیر را برو» hands ten points to the planner**, which finds its own road between them, so the plan can differ a little. The app says so.
- **The admin map** shows the tiles of our own offline packs through the admin server. Outside a pack the background is plain, and the page says which area has a map. Town names are drawn by the browser, so no font server and no RTL plugin.
- **Place ids are derived from the OSM id**, so a place in a downloaded pack is the same place on any server.
- **Found on the way: a ride ended while paused was deleted.** So was one ended right after going on, before the next GPS fix. The end time came from a fix that the pause had cleared, and a ride without an end counted as «no movement». On `main` since M5a, fixed in M6a with tests.

**D-055: Hazards, user moderation, premium stub and analytics (M6b)** (2026-12-24; its premium part is superseded by D-056)

- **How long a report stays** (engineering guesses, to be tuned with real reports): animals 2 h, oil 12 h, closure 24 h, gravel 72 h, construction 168 h. «هنوز هست» starts the time again. One «دیگر نیست» halves what is left; two of them, if they outnumber the confirmations, end the report.
- **Voting needs to be near**: within 1 km of the hazard, by the phone's own position. Nobody votes on their own report.
- **A second report of the same kind within 100 m** counts as a confirmation, so one stone fall is not ten dots.
- **Reports are visible at once (D-008); their voice note is not.** Others hear it only after a moderator has. A note is at most 15 s and the microphone is used only after a tap on the button.
- **Without a connection** the report waits on the phone and goes out with the time and place where it was made. The app doesn't take a position worse than 100 m; it waits for a better one.
- **The checkpoint type** is not in the app, and the API refuses it while `HAZARD_CHECKPOINT_ENABLED=false` (D-011).
- **Suspend and ban**: only a superadmin, never on a superadmin, always with a reason. A ban also takes the rider's hazards off the map. The list of users and the audit log are for superadmins only, and the audit log never holds a phone number.
- **Analytics count, they don't follow.** Active days per user, and the start of a curated route. Rides and kilometres come only from riders who said yes in «سفرهای ثبت‌شده»: day, distance and moving time of a ride, no position and no line. It is **off until they agree**; switching it off deletes what was sent. Days are Tehran days. Staff are not counted. So the ride numbers are a lower bound, and the admin page says so.
- **Premium is a stub.** Only the line of a premium route is locked; its description, photos and reviews are open, and safety features are never behind it. The test purchase says that no money moves. **The price is not decided** (`PREMIUM_MONTHLY_RIAL=0`), and with a real payment provider nothing is sold until it is. Premium places stay marked, not locked.

**D-056: The app is free; ads and sponsored places instead of premium (M7)** (owner, 2026-12-26)
Supersedes everything about premium, payment and `PAYMENT_PROVIDER` in D-019, D-022 and D-055.

- **No subscription.** Every route is open. The subscription and checkout tables, the payment provider and the premium screen are gone. Nothing of value was in them: the purchase was a stub.
- **`verified` is editorial and not for sale.** The old `premium` mark on places was folded into it. It always needs an internal note about our own visit (form, API and a database check). Rows that were verified without one got a note that says exactly that. Verified places may be listed first, sponsored ones never are.
- **Five ad slots, in code, not in a setting:** a route, the page of a place, a recorded ride, saved trips, and the list of recorded rides (the app has no other journal). There is no slot for the map, navigation, recording, hazards, SOS or the crash countdown, so nobody can switch one on there. While a ride is being recorded no page shows an ad.
- **Text only**, labelled «تبلیغ», with the name of who pays, last on the page and away from the buttons. No picture, video, pop-up or script. A tap opens the browser.
- **No ad library in the app.** The phone asks our API, and the API asks the network with the name of the slot and nothing else: no rider, position, address or device. Android's advertising id is blocked in `app.json`. A network that can't work this way needs a new decision.
- **`ADS_PROVIDER=mock|none`.** `mock` shows sample ads that say so, and is refused in production; `none` leaves only ads sold directly. Direct ads go before the network. Tapsell, Adivery or Yektanet comes after the privacy review in `docs/DATA-SAFETY.md`.
- **Sponsored places** have a text and dates and carry «سپانسری» in the results and on the card. **Their place in the results does not change.** The phone keeps the list, so the mark is there offline too and ends on its last day. It fetches the whole list, because asking for an area would tell where the rider is. A hospital can't be sponsored.
- **Counts are totals per day.** There is no rider in that table. The same rider counts once a minute; staff don't count. A view needs half of the ad on the screen. The numbers are approximate: fine for a report, not proof for an invoice.

**D-057: Deleting an account (M8)** (2026-12-27)

- **At once and for good**, no waiting period: in the app (profile, «حذف حساب») and on the web page `/account/delete` of the API, with a code by SMS. The page is for who has removed the app and for a blocked account, which can't sign in. Google Play asks for such an address.
- **Everything goes:** the rows of the rider, photos and voice notes, shared links, active hazards. Files go through a job, so a storage that doesn't answer is tried again. A test searches every table for the rider's id, number and name, so a new table can't be forgotten.
- **What stays:** the audit log keeps that a decision was made and by whom, without the rider's text, position, name or number. Unsaved plans expire from the cache within a day.
- **A suspended or banned account** loses its data too, but number, status and reason stay. Otherwise deleting would be the way around a ban.
- **Staff can't delete themselves** while they have a role: the audit log would lose who did what. Someone takes the role away first (`user:role`).
- **On the phone** the recorded rides go too, like at sign-out; the page says so and points to GPX first. Downloaded maps stay. A second phone is signed out, but its recorded rides stay on it.
- **No answer to the deletion:** the app asks whether the session still exists. It wipes the phone only if the server says it doesn't.

**D-058: Three web panels: structure and data model (W1–W5)** (owner's order 2026-12-27; the details are ours)

_Apps_

- **`apps/admin` stays for staff. `apps/web` is new**, one Next.js app with three areas: public, `/account`, `/business`. Two apps, so that a mistake in a public page can't open a staff page, and the staff cookie lives on another origin.
- **The browser talks only to `apps/web`.** Pages are rendered on the server and call the API from there. Photos, map tiles and a short list of public calls go through route handlers of the web app. No CORS, no token in browser JavaScript (as in D-025), and one origin that has to be reachable from inside Iran. The CSP allows nothing else, so a foreign asset can't slip in.
- **`WEB_API_KEY`: who is asking.** The API sees every web visitor with the address of the web server, which would put the whole country under one limit per IP. The web app therefore sends the visitor's address in a header, and the API believes it only together with a shared secret.
- **Public pages are rendered once and kept for five minutes** (ISR). A change in the admin is on the web within that time. Ads are fetched by the browser afterwards, so they are not in the kept page.
- **One URL per thing:** `/places/<id>`, `/routes/<slug>`, `/t/<share slug>`. Shared trips are `noindex`, as before. The address a phone shares (`<API>/t/<slug>`) stays valid: with `WEB_URL` set, the API sends it on to the web page.

_Map_

- **MapLibre GL JS with our own PMTiles.** Province packs come from the same files as on the phone. A small overview of Iran (`basemap:build`, zoom 0–7) lies under them, so the map is not empty where there is no pack yet. Without either, the page says that it has no background there.
- **Names on the web map are drawn by the browser** (as in D-054): no font server, no RTL plugin.
- The style and the names are one package, `packages/webmap`, used by admin and web.

_Search_

- **The web uses the rules of the phone:** the same `normalizeFa`, each word a prefix, the same order. The database needs the normalised name in a column, so there is an SQL copy of `normalizeFa`; a test compares the two on every name we have.

_Ads and sponsors on the web_

- **Of the five slots of the phone two are public pages: a route and a place.** Recorded rides exist only on the phone, and saved trips are in `/account`, where the owner wants no ads. The map, the planner, `/account` and `/business` have none.
- **A visitor without an account counts** once a minute per address. The address is only the key of a counter in Redis that lives for that minute.

_Business accounts (W3)_

- **`business_owner` is a role in a business (`BusinessMember`), not in `User.role`.** The same person rides and owns a workshop, with one phone number. As a user role it would take their rider account away. Staff can't be members.
- **`BusinessAccount`**: name, contact, status `pending | approved | rejected | suspended` with a reason. **`Place.businessId`** says who manages a place; it is set only by an approved claim.
- **`PlaceClaim`** is every request about a place: `existing`, `new` or `edit`. It holds the proposed fields, the evidence and the decision. A new place becomes a row in `Place` only when it is approved, so nothing unapproved can leak into the map, a pack or the search. Edits wait too: a changed phone number is the easiest fraud.
- **A business never sees a button for reviews other than «پاسخ».** One short answer per review (`ReviewReply`), labelled as the owner's, public after moderation. `verified` and its note are not in any form of theirs, and the API drops them.
- **Deleting the account of the only owner** closes the business: its places stay on the map without an owner, its campaigns end. The money side of a campaign is kept without the person.

_Sponsorship (W4)_

- **`SponsorshipCampaign` replaces `SponsoredPlace`**; the rows are moved, those set by staff have no business and no price. `/sponsored-places` keeps its answer, so installed apps go on working.
- **`SponsorshipPackage`** (name, placement, days, price in toman) is edited in the admin and copied into the campaign when it is bought. No price is seeded: it is the owner's to decide.
- **`draft → pending_review → active ⇄ paused → ended`, or `rejected`.** Payment comes before review, through `PaymentProvider=mock|none`; Zarinpal comes later. The mock says that no money moves and is refused in production. What happens to the money of a rejected campaign is decided with the real provider.
- **Caps:** how many places in one answer may carry the mark, and how many campaigns may run in one region. Whoever is over the first cap is an ordinary result then: no mark, no count, never a paid place without its label.
- **`BusinessDailyStat`**: views, opens, calls and directions per place and Tehran day. Totals only, like `AdCount`.
- **Paying never changes** the facts of a place, `verified`, its stars, the difficulty of a route or the order of results.

### D-059: planning without an account, and the rider's session on the web (W2)

- **`POST /trips/plan` and `/geocode` are open to visitors.** 10 plans in 10 minutes per address, and 600 an hour for all visitors together, since a real routing service bills every call. Riders keep their own limit (30). Both numbers are guesses until there is a real key and real traffic.
- **A visitor's plan is kept for a day under its random id**, and whoever signs in and names that id can save it. So nothing is planned twice and nothing is stored about the visitor.
- **`modelId`**: somebody without a garage gets a fuel plan for a motorcycle from the catalogue, never calibrated, with the standard tank and no luggage.
- **`packages/bff`** holds the session of both Next apps (tokens in httpOnly cookies, refresh, the steps of the SMS sign-in). A refresh that fails because the API is down no longer signs anybody out.
- **The draft lives in the tab** (`sessionStorage`): it survives a reload and the way to the sign-in page, and is gone with the tab.
- **One link for the phone and the web:** both share `/t/<slug>` of the same saved trip. **Recorded rides have no page**: a ride never leaves the phone (DATA-SAFETY), and a page would mean uploading it. That is the owner's decision.
- **No ads** on the planner, on a trip or anywhere under `/account`. A sponsored place in the planner's search carries the mark and is not counted.

### D-060: W3 details: businesses and their places (adds to D-058)

- **An owner fills in the whole form, staff see old beside new.** A change to a place is a claim of the kind `edit` and waits like the others. Until it is approved the public page keeps the old facts.
- **An owner can prepare claims while the account waits**, but a claim can't be approved before the account is. A rejected account can be corrected and sent again; an approved name can't be changed from the panel.
- **A decision counts for what was on the screen.** A photo added meanwhile changes the version, and staff have to look again.
- **Papers are deleted with the decision**, approved or not. Photos meant for the page become ordinary place photos and pass photo moderation too.
- **A place has one owner.** Another business gets it only after staff have suspended the first.
- **An owner can't rate the own place**; a rating from before is taken down with the claim.
- **A changed review sends the owner's answer back to moderation**, so that an answer never stands under words it wasn't meant for. When a place changes hands or the business is suspended, its answers disappear.
- **The answer is labelled «پاسخ صاحب مکان»** on the web and in the app.
- **Limits:** 5 open claims, 6 photos per claim, 60 changes an hour. They are guesses.
- **Deleting the owner's account deletes the business**, its claims and answers, and the files. Its places stay, without an owner. W4 adds what has to be kept about payments.
- **Editors decide about businesses and claims, moderators about answers.**

### D-061: W4 details: sponsorship campaigns (adds to D-058)

- **What is sold is the mark, for some days, on one place.** One mark per place at a time. The price and the days are those of the moment the draft was made; a package that is no longer sold can't be paid.
- **A hospital can't be sponsored**, and neither can a place of a business that is not approved. If staff suspend the business, its marks are gone at once and the days go on running.
- **No day is lost to us:** a campaign that waited for the review starts on the day of the approval, and the days of a pause are added at the end.
- **"Ended" is worked out from the last day**, so no job at midnight can fail.
- **Cap per answer (3):** the places take turns by day, by a hash of day and id, the same on the server and on the phone. Those over the cap are ordinary results in the same position. The page of a place always carries its mark.
- **Cap per region (20):** counted for the days asked for, before the payment and again at the approval. A region is a row of `Province`; everything outside the regions we have loaded counts as one. Both numbers are guesses, and staff change them in the admin.
- **The provider is asked while the campaign is locked**, and a payment for something already paid is not verified, so nobody pays twice. A payment that came through always leads to the review, even if the region has filled up meanwhile: staff then decide.
- **What happens to the money of a rejected or stopped campaign is open.** It has to be decided with the real provider. Today no real money can come in.
- **Payments of the mock are never added to the revenue**; the admin shows them apart, as not real.
- **What the owner sees:** marks shown, page opened, call and way there, per day, for places that have an owner. The web counts always. The app counts only sponsored places, because telling the server about every place a rider opens would give away where they are heading.
- **The mark set by hand in the admin stays**, as a campaign without a business and a price. It obeys the same caps.
- **Editors only** see campaigns, packages and revenue; moderators don't.
- **Deleting the owner's account** ends the campaigns, deletes the drafts, and keeps place, days, price and payment without business and text.

### D-062: launch rules for businesses (owner's decision; changes D-058, D-060 and D-061)

- **Packages:** 7, 30 and 90 days for 149,000, 490,000 and 1,190,000 toman, put in by the migration, shown as launch prices and editable in the admin. Nothing renews by itself.
- **Marks:** 3 per list as before, and at most 1 among the first three results. The first three are what the person sees, so towns count too. A map has no first results. Order never changes; a second sponsor up there is an ordinary result for the day.
- **All limits are in one table** (`Limits`) and one form in the admin: the marks, 20 campaigns per region, 5 open requests per business, 20 plans per address in ten minutes without an account. The guard for all visitors together (600 an hour) is there too, because the routing service is paid per call.
- **Proof of ownership:** the number of the place, a photo of its sign, or the business licence. The admin says whether the number is the one we have and whether they signed in with it. Only the second is a proof: the number of a place is public. Without the photo a request can't be approved.
- **One open request per place.** Whoever comes second, or wants a place that has an owner, is told so and can send a dispute. Staff see both, and approving a dispute takes the place from its owner. A mark the old owner bought is hidden then; staff end that campaign by hand.
- **SMS after a decision** about a business or a request, with up to 100 letters of the reason, to the number they sign in with. The job holds only an id. The mock prints it until Kavenegar is there.
- **Merging:** only when every run for the last commit that changed code is green, the emulators included. The CI of a later formatting commit is not enough (that happened with W4).

### D-063: Zarinpal, money back and days left (owner's decision; D-061 had left it open)
- **Zarinpal is an adapter** behind `PaymentProvider`; NextPay or IDPay would be further ones. It is written from their official Node SDK and what a search shows of their documents. Their servers reset every connection from where it was written, so **nothing in it has been tried against Zarinpal**. A constant in the code (`ZARINPAL_TESTED`) keeps it out of production, not a setting, so that switching it on is a reviewed change after [W7](./manual-tests/W7.md).
- **Amounts go out in rials.** It is their default and the unit of refunds; mixing the two units would be an error by ten.
- **What the payer's browser says is never believed.** The API asks Zarinpal. An answer we don't understand leaves the payment open. If the payer never comes back, we ask by ourselves after 15 minutes. What we never confirm goes back to the payer by Zarinpal's own rule.
- **Rejected before it starts:** all the money goes back by itself, through a job. It is sent once. If the answer is lost, nobody knows whether it went out, so staff look in Zarinpal's panel and write down the number (tab «بازپرداخت باز»). Trying again by itself could pay twice.
- **Finding the transaction for a refund** needs a search by its number, because payment and refund are two different services there. Unless exactly one transaction with exactly this amount is found, nothing is sent.
- **The owner pauses or stops:** no money. The days left go on, or pay for one more campaign, which is reviewed like any other. A day that has begun counts as used; otherwise pausing every evening would never end. If staff reject that campaign, its days come back. Days left have no expiry date.
- **An owner can't lift or end what staff paused,** or stopping would turn a violation into credit.
- **Staff end it:** neither money nor days; the reason is required, shown to the owner and in the audit log.
- **Revenue** leaves out what goes back.
- **Terms** are at `/terms`, linked on the sponsorship page and next to the pay button. Not in the footer: a line there makes the map smaller on every phone. They say what was decided here; a lawyer hasn't read them.

### D-064: days left expire, the terms are a draft, two adapters locked (owner's decision; changes D-063)
- **Days left can be used for twelve months**, counted as the same Jalali day a year later (30 Esfand becomes the 29th). The new campaign has to be sent by that day; it may run beyond it. Nothing renews by itself.
- **The date stays with the days.** A campaign made from them keeps it when it is stopped again or rejected. Otherwise using and stopping would renew them for ever.
- **A paused campaign has no such date**: its days are not credited, they wait. Whoever pauses and never goes on keeps them.
- **`/terms` says «پیش‌نویس — در حال بازبینی حقوقی»** until `TERMS_REVIEWED` (`packages/shared/src/sponsorship.ts`) is true. The same constant keeps real payments out of production, so the note can't go without the lock, or the other way round.
- **The footer links to `/terms` on every page**, inside a line that had room. The map stays as large as it was.
- **Neshan is refused in production** like Zarinpal, by `NESHAN_TESTED`, until [M3b](./manual-tests/M3b.md) (c) is done. The mocks are refused too, so **the API can't start in production at all before that**.
- **One download per map tile.** MapLibre asks twice for the same tile at times, and Chrome's cache broke off one of two identical range requests now and then. Visitors would have seen a hole in the map; we saw a test that failed once in ten runs. See [FLAKES](./FLAKES.md).

### D-065: one design for all surfaces (owner's approval)
- **[docs/design/DESIGN.md](./design/DESIGN.md) decides** colours, type, glass, drawings and what each screen looks like. It replaces the road-sign look of the web (W1) and the orange-on-white of the app, step by step: D1 parts, D2 map, D3 app, D4 web and business panel, D5 admin.
- **Only the look changes.** Behaviour, API, data, texts and what the tests prove stay.
- **`packages/ui` is the one source.** The CSS and the SVG files are generated from it; a test fails when they differ, and another computes the contrast of every pair of colours.
- **`expo-blur` is in, `expo-linear-gradient` is not:** the design has no gradient. Lucide is copied (45 paths), not a dependency.
- **Glass over the live map is a .85 fill without blur on Android.** Real blur only over drawings and photos, from Android 12.

### D-066: what the map does where the design could not be followed to the letter (D2)
- **The coast is the outline of the water areas.** The tiles have no coast line; this is the fallback agreed for that case.
- **Places have a dark disc in both themes,** not an "ink" one: at night ink is nearly white, and amber on it can't be seen (1.7:1).
- **Hazards became a sign standing on its corner.** Yellow dots beside amber dots for places would have looked the same.
- **The symbols in the app are one bundled picture for each theme** (`assets/map/sprite-*`), because MapLibre can't read SVG there. A test draws them again and compares.
- **Frame times are compared with `main` in the same emulator run,** and more than 10% worse fails the run. The extra start of the app costs some minutes on branches, nothing on `main`.

### D-067: the app in the new design (D3)

- **The phone decides between light and dark;** navigation, recording, SOS, the crash countdown and the hazard screen are always dark, up to the clock. There is no switch in the app.
- **Riding screens name their theme themselves** (`ThemeProvider name="ride"`). The frame around all screens (clock, Android's buttons) learns it from the address of the screen.
- **No `expo-splash-screen` and no `expo-system-ui`.** The native template follows day and night already, and one small config plugin (`plugins/with-splash.js`) sets the splash and the first colour. Expo prints a notice about `expo-system-ui` while building; it can be ignored on Android. On iOS nothing of this has been built or seen.
- **Android's own buttons follow the screen, not the phone.** React Native colours them once at the start, so a dark riding screen had a white bar under it. A small native module of our own (`modules/nav-bar`) sets them; no new dependency.
- **Every screen paints its own ground;** the stacks around it are transparent. Before, the same colour was painted four times on top of itself, which cost drawing time.
- **Launcher icon and splash are drawn in code** (`packages/ui/src/brand.ts`) and written as pictures by a test, like the map symbols.
- What could not be built as planned is listed in [DESIGN §4](./design/DESIGN.md).

### D-068: web and business panel in the new design (D4)

- **The theme follows the browser,** `/` is always dark. There is no switch. The page says its theme with `data-theme` on `<body>`, set from its address (`apps/web/src/components/Body.tsx`).
- **The API uses `packages/ui` too:** link previews and its two own pages take the colours from there. A new link inside the repository, no new package from outside.
- **Link previews kept by a messenger or a browser** may look old for a day or longer; we can't call them back.
- **Our own contrast check, no axe:** it reads the colours the browser really shows, and over the map it takes the worst case, white and black. It does not see text inside pictures or on the map itself; those are tested in `packages/ui`.
- What differs from the plan is listed in [DESIGN §4](./design/DESIGN.md).

### D-069: the admin in the new design, and what was measured (D5)

- **The admin follows the browser's theme** and uses the same colours, drawings and glass as the rest. Texts, links, labels and test ids are the old ones; new is only the button «فهرست» on phones. Where the plan left room, [DESIGN](./design/DESIGN.md) §4 says what was chosen.
- **One reader for contrast and sizes** (`@ride/ui/seen`) for web and admin, so both are held to the same rule. No new dependency.
- **`@ride/shared` is marked `sideEffects: false`.** Every page of the web loaded the whole validation library, 35 kB of it unused. A module that does something when it is imported must not be added to that package any more.
- **Speed is measured by hand, not in CI:** `apps/web/scripts/speed.mjs` compares two running builds. Times on a shared CI machine vary too much for a limit. The frame times of the app stay a limit in CI.
- **`user:role` takes several numbers,** so the test setup needs four starts instead of 27.

### D-070: a test build for phones (M9)

- **One switch at build time,** `EXPO_PUBLIC_PREVIEW=1`. Without it `app.config.ts` returns `app.json` untouched, so no store build can get plain HTTP or the address field by accident; a test checks that. The production guard of the API is not changed and knows nothing of previews: a preview server is a development server.
- **The label «نسخهٔ آزمایشی — دادهٔ نمایشی»** stands beside everything made up, in addition to the sentences that were already there. Curated sample routes don't get it: their roads are real and they already say «نمونه».
- **«آدرس سرور» is on the sign-in screen and in the profile.** Asked for was the sign-in screen only. But a computer gets a new address now and then, and signing out to type it would delete the rides on the phone.
- **The code of the mock SMS is on the screen.** The app asks `/dev/otp`, which no server in production has.
- **The default port is 4000,** where the API listens. 3000 is the admin.
- **`pnpm preview:serve` has its own database, Redis number and folder** (`ride_preview`, 1, `apps/api/storage-preview`), so `pnpm dev` is not touched, and it says every setting itself, so a real key in `.env` is not used. The secrets are made up on the computer, because those in `.env.example` are public and this server is on a network.
- **The maps of Gilan come from the release,** ready made (17 MB). Building them needs GDAL and go-pmtiles, which a Windows computer doesn't have.
- **The web runs with `next dev` there,** because the sign-in cookies of a production build work only over HTTPS.
- **Sample data:** demo account `09000000000` with a bike and two planned trips, one invented place «کافه‌ی نمایشی رکاب» with a «سپانسری» mark, made through the API itself. No hazards (somebody could brake for one), no rides (those exist only on the phone), no emergency contact (an invented number could be a real person's).
- **A release only from a tag `v*-preview.*` or by hand.** The workflow tries the very APK that it publishes: installed on an emulator, against `pnpm preview:serve`. Pull requests don't build it.
- **Signed with Android's public debug key,** the one in the template, so each preview installs over the last one and there is no secret to keep. A store refuses it.
- **The version is `0.1.0.1` for `v0.1.0-preview.1`:** `expo-localization` fails on anything but digits and dots.

## Before store upload (checklist)

Don't ship any of these by accident:

- [ ] The build has no `EXPO_PUBLIC_PREVIEW`, and it is signed with a key of our own, not with Android's public debug key (D-070).
- [ ] Replace the placeholder Android `package` and iOS `bundleIdentifier` `app.rekab.ride` in `apps/mobile/app.json`. They can't be changed after the first upload.
- [ ] Confirm or replace the working name «رکاب» (`app.json` `name`, `packages/shared` i18n `app.name`, admin title) and clear the trademark.
- [ ] Open-Meteo commercial plan or self-hosting is in place (PLAN R4).
- [ ] Real SMS provider configured; boot guard passes with `NODE_ENV=production` (D-022).
- [ ] `HAZARD_CHECKPOINT_ENABLED=false` (D-011).
- [ ] `NESHAN_TESTED`, `ZARINPAL_TESTED` and `TERMS_REVIEWED` are true, each in its own reviewed pull request after its checklist (D-064).
- [ ] A real routing key (Neshan, M4b): until then routes are mock lines and say so. Its terms allow what the app does.
- [ ] An ad network is chosen and has passed the privacy review in `docs/DATA-SAFETY.md`, or `ADS_PROVIDER=none` (only ads sold directly). The boot guard refuses `mock`.
- [ ] `PAYMENT_PROVIDER=none` until a real provider is built. The boot guard refuses `mock`.
- [ ] The store entry says that the app contains ads, and its data form matches `docs/DATA-SAFETY.md`.
- [ ] A privacy policy that names position, contacts for SOS, the microphone, the optional ride totals and the ads.
- [x] A rider can delete their account and data (D-057).
- [ ] The address of the deletion page (`https://<API>/account/delete`) is in the store's data form and in the privacy policy, and opens from outside.
- [ ] The emergency numbers 115 and 112 are confirmed (D-051).
- [ ] Persian voice recordings are in the app, or it says «فقط نوشته» on phones without a Persian voice (PLAN R3).
- [ ] Crash detection has passed `docs/manual-tests/M5.md` (e), or its switch is removed.
- [ ] The app shows the licence texts of all bundled libraries, generated from the build (`THIRD_PARTY_NOTICES.md` lists only the main ones).
- [ ] OSM/ODbL attribution is visible on every map screen.
