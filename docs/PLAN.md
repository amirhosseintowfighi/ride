# PLAN — ADV ride app (working name: «رکاب»)

Status: **approved 2026-12-20** (۲۹ آذر ۱۴۰۵), with the answers in §12 folded in. Progress is tracked per milestone in §8.

Legend used throughout: **[verify]** means I believe it but haven't checked it against primary docs or a device yet. It gets checked in the milestone named next to it, and the result goes into `docs/DECISIONS.md`.

---

## 1. Principles

1. **Offline-first.** The phone is the source of truth while riding. The server is where data syncs and gets curated. Every write the rider makes goes to SQLite first, then a sync outbox.
2. **Provider interfaces everywhere.** Every external service sits behind an interface with a `mock` and a `real` implementation, selected by env var (`ROUTING_PROVIDER=mock|neshan`, …). The whole system boots and can be demoed with mocks only.
3. **Honest data.** Every Place, Route and FuelStation carries `source: seed | osm | admin | user` and `verifiedAt`. Seed records show a visible «نمونه» badge. No fuel prices or road conditions are ever generated. When there's no data, the app shows an empty state.
4. **Glanceable riding UI.** Ride-mode screens use touch targets of at least 64 dp, at most about 3 words per element, high contrast for daylight, no text input, and one-thumb reach. Anything that needs typing is blocked while speed is above 10 km/h.
5. **Boring code.** Fastify instead of NestJS, plain SQL for PostGIS, no custom frameworks.
6. **Shutdown-proof assets.** The API runs in an Iranian DC (ArvanCloud). Every foreign asset (PMTiles basemap, OSM extract, fonts/glyphs, voice clips, docs UI assets) is bundled in the app or mirrored to our own storage. At runtime nothing depends on a foreign host except the external providers, and each of those sits behind an interface with a cached or degraded fallback.

---

## 2. Architecture

```
ride/                         pnpm workspaces + Turborepo
├─ apps/
│  ├─ mobile/   Expo (dev client, not Expo Go) + RN + TS
│  │            MapLibre RN · expo-location + expo-task-manager · op-sqlite
│  │            Zustand (UI/session state) · TanStack Query (server state)
│  ├─ admin/    Next.js App Router + TS + Tailwind + shadcn/ui, dir="rtl"
│  └─ api/      Fastify + Prisma + PostgreSQL 16/PostGIS 3 + Redis + BullMQ
├─ packages/
│  ├─ shared/   Zod schemas, DTO types, i18n strings (fa, en scaffold),
│  │            Persian text utils (digits, ی/ک normalisation, Jalali)
│  ├─ geo/      pure TS geo math: haversine, bearing, curvature, resampling,
│  │            route corridor, elevation smoothing, GPX writer
│  ├─ models/   (M3) fuel model, difficulty model, ride-score, hazard decay
│  │            (pure, deterministic, heavily unit-tested)
├─ infra/       docker-compose.yml (postgres+postgis, redis, minio)
└─ docs/        PLAN.md, DECISIONS.md, providers.md, manual-tests/*.md
```

Why `geo` and `models` are separate from `shared`: they're pure computation that both mobile (offline) and API run, and they have the highest test density. Keeping them apart keeps `shared` lightweight.

**Why Fastify over NestJS:** less magic, faster cold start, and the Zod type provider gives one schema source for request validation and OpenAPI. Recorded as D-001.

### 2.1 Runtime flows

- **Plan trip (online):** mobile → `POST /trips/plan` → API calls `RoutingProvider` (alternatives) → enriches with `ElevationProvider` and OSM road attributes (surface/highway/curvature) → ADV re-ranking → fuel plan + difficulty + `WeatherProvider` sampling → returns `TripPlan`. Mobile stores it as a **trip pack** in SQLite. The pack holds geometry, maneuvers, elevation, POIs in a corridor, fuel stops, a weather snapshot and the voice-prompt list.
- **Plan trip (offline):** the fuel and difficulty models run on-device over a cached trip pack. New routes can't be computed offline in v1 (see Q2).
- **Ride:** a native foreground service appends points to a log file (D-048, was SQLite). The live stats engine (`packages/geo`) runs in JS. An outbox syncs in batches when online, with idempotent upserts keyed by client UUIDs.
- **Jobs (BullMQ):** offline-pack metadata refresh, weather cache warm-up, hazard decay sweep, analytics rollups, photo thumbnailing.

### 2.2 Provider interfaces (all in `apps/api/src/providers/*`, mobile has `TileProvider`/`VoiceProvider` locally)

| Interface                | Real impl (v1)                                                                   | Mock                                            | Notes                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `TileProvider`           | Protomaps PMTiles basemap, self-hosted static files (S3-compatible)              | small bundled PMTiles of Tehran–Chalus area     | Offline packs are **predefined province packs** with an exact byte size, not an estimate (D-004) |
| `GeocodingProvider`      | **Neshan** search + reverse                                                      | in-memory index over seed places                | Map.ir as alternative adapter later                                                              |
| `RoutingProvider`        | **Neshan** direction API                                                         | deterministic router over a seed road graph     | Interface takes `profile`, `avoid[]`, `alternatives`, so it can host a Valhalla adapter later    |
| `ElevationProvider`      | Open-Meteo Elevation API (Copernicus DEM ~90 m)                                  | synthetic profile from seed DEM samples         | Neshan doesn't provide elevation **[verify M3]**                                                 |
| `RoadAttributesProvider` | PostGIS table imported from OSM Iran extract (`highway`, `surface`, `tracktype`) | seed table                                      | Needed because the routing APIs don't expose surface/curvature (D-006)                           |
| `WeatherProvider`        | Open-Meteo forecast (hourly temp, precip, precip-prob, wind, gusts, visibility)  | fixture-driven, including bad-weather scenarios | **Licensing: free tier is non-commercial** (see Risks R4)                                        |
| `NotificationProvider`   | SMS: Kavenegar (OTP via template) · Push: stub                                   | logs OTP to console + `GET /dev/otp` (dev only) |                                                                                                  |
| `AdsProvider`            | none yet; a network after a privacy review                                       | sample ads that say so                          | Asked by the server with the slot name only (D-056)                                              |
| `StorageProvider`        | S3-compatible (ArvanCloud Object Storage or any S3)                              | local disk / MinIO                              | photos, PMTiles packs, GPX                                                                       |
| `VoiceProvider` (mobile) | pre-recorded Persian clip set + phrase concatenation; OS TTS fallback            | text-only banner + beep                         | Persian TTS isn't reliably available on devices (R3)                                             |

Why Neshan over Map.ir: as far as I know Neshan publishes direction (with alternatives), search and reverse-geocoding web APIs with a free developer tier, and it supports a motorcycle vehicle type (confirmed, D-046). Map.ir is a reasonable second adapter. Final choice goes in D-002 after I read both APIs' current docs.

---

## 3. Data model (Prisma; PostGIS columns via `Unsupported("geometry(...)")` + raw SQL helpers)

| Entity                | Key fields                                                                                                                                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                | id, phoneE164 (unique, +989…), displayName, weightKg, role (`rider`/`moderator`/`editor`/`superadmin`), status (`active`/`suspended`/`banned`), emergencyContacts (json, also cached on device), createdAt                         |
| `OtpChallenge`        | phone, codeHash, expiresAt, attempts, ip — rate-limited                                                                                                                                                                            |
| `MotorcycleModel`     | make, model, yearFrom/To, category, tankL, reserveFraction (default 0.15), massKg, cdA, crrAsphalt, crrUnpaved, etaEngine, etaDrivetrain, auxPowerW, idleLph, **paramSource** (`manufacturer`/`estimate`), notes                   |
| `UserMotorcycle`      | userId, modelId, nickname, odometerKm, overrides (json), luggageKg, calibrationFactor, calibrationN, calibrationSpread                                                                                                             |
| `FuelLog`             | userMotorcycleId, liters, odometerKm, fullTank, at, predictedLiters (stored for calibration audit)                                                                                                                                 |
| `Ride`                | id (client UUID), userId, userMotorcycleId, plannedTripId?, startedAt, endedAt, distanceM, elapsedS, movingS, avgKph, maxKph, elevGainM, fuelEstL, fuelEstLowL, fuelEstHighL, geom (LineString, simplified), visibility, shareSlug |
| `RideTrackPoint`      | rideId, seq, t, lat, lon, alt, accuracy, speed, heading — partitioned by month, or kept as compressed polyline blob if volume demands it (decided in M5)                                                                           |
| `Route` (curated)     | slug, title, summary, geom (LineString), tags[], status (`draft`/`published`/`archived`), difficultyAuto, difficultyBreakdown (json), difficultyOverride (1–10)?, season, source, createdBy                                        |
| `RoutePhoto`          | routeId, storageKey, caption, order, moderation                                                                                                                                                                                    |
| `RouteReview`         | routeId, userId, stars 1–5, text, photoKey?, moderation (`pending`/`approved`/`rejected`)                                                                                                                                          |
| `PlaceCategory`       | key (`attraction`/`fuel`/`repair`/`rest`/`restaurant`/`hotel`/`hospital`/`camp`), nameFa, icon                                                                                                                                     |
| `Place`               | categoryId, name, nameFa, point (Point), phone, openingHours (OSM syntax), priceRange, verified, **testedNote** (internal), source, osmId?, verifiedAt                                                                             |
| `PlacePhoto`          | placeId, storageKey, uploadedBy, moderation                                                                                                                                                                                        |
| `PlaceReview`         | placeId, userId, stars, text, photoKey?, moderation — needed for "rate a place"; `RouteReview` alone can't cover it                                                                                                                |
| `FuelStation`         | placeId (1:1 extension), fuelTypes[] (`regular`/`super`/`cng`/`diesel`), fuelTypesVerifiedAt? — fuel types stay **unknown** unless verified                                                                                        |
| `HazardReport`        | type (`gravel`/`oil`/`construction`/`animals`/`checkpoint`/`closure`), point, heading?, audioKey?, reporterId, createdAt, confirms, denies, moderation, expiresAt                                                                  |
| `HazardVote`          | hazardId, userId, vote (+1/−1) — unique per user                                                                                                                                                                                   |
| `PlannedTrip`         | userId, userMotorcycleId, waypoints (json), options (json), planSnapshot (json), shareSlug, createdAt                                                                                                                              |
| `WeatherSnapshot`     | plannedTripId?, fetchedAt, provider, samples (json: point, eta, values)                                                                                                                                                            |
| `AdPlacement`, `Ad`   | slot on/off; advertiser, title, body?, url, slots[], startsOn, endsOn                                                                                                                                                              |
| `SponsorshipPackage`  | name, placement, days, price in toman, for sale or not                                                                                                                                                                             |
| `SponsorshipCampaign` | place, business, copy of the package, label, startsOn, endsOn, status, reason, region                                                                                                                                              |
| `SponsorshipPayment`  | campaign, provider, amount, status, receipt, refund                                                                                                                                                                                        |
| `BusinessDailyStat`   | place, day, views, opens, calls, directions; no rider                                                                                                                                                                              |
| `AdCount`             | day, slot, ref, views, clicks (no rider)                                                                                                                                                                                           |
| `AuditLog`            | actorId, action, entityType, entityId, before (json), after (json), at, ip                                                                                                                                                         |
| `OfflinePack`         | regionKey, nameFa, bbox, version, bytes, sha256, storageKey, builtAt                                                                                                                                                               |

Every user-generated table gets a `moderation` state. Public queries filter on `approved`. Hazards are the exception: they show as `pending` immediately, because safety needs speed, and moderators can remove them. Recorded as D-008.

---

## 4. Fuel model (`packages/models/fuel`)

Per route segment _i_ (resampled to ~50 m), with speed `v` (m/s), head-wind component `w` (m/s, positive into the rider), grade θ, acceleration `a`:

```
ρ      = p(h) / (287.05 · T),   p(h) = 101325 · (1 − 2.25577e-5·h)^5.25588
F      = Crr(surface)·m·g·cosθ + m·g·sinθ + m·a + ½·ρ·CdA·(v+w)·|v+w|
P_wheel = F · v
P_eng  = max(P_wheel, 0) / η_drivetrain + P_aux
fuel_L = (P_eng / (η_engine · LHV)) · Δt     + idle/overrun floor when P_wheel ≤ 0
LHV    = 32.0e6 J/L (gasoline, documented constant)
```

- The `m·a` term matters on ADV routes. The **speed profile** is built per segment as `min(roadClassSpeed, surfaceCap, √(a_lat·R_curve), userCruiseCap)`, then smoothed with accel/decel limits. So pass roads (گردنه) with many hairpins cost the fuel they really cost.
- **Wind**: the hourly forecast at each segment's ETA, projected onto the segment heading.
- **Mass**: bike (catalog) + rider weight + luggage. Passenger is a v1 toggle that adds a weight.
- **Confidence range**: 200-sample seeded Monte Carlo over the parameter uncertainty (CdA ±15 %, Crr ±25 %, η ±15 %, wind ±forecast spread, mass ±5 %). It reports P10/median/P90, displayed as e.g. «۵٫۸ تا ۶٫۹ لیتر در ۱۰۰ کیلومتر».
- **Range and reserve**: `remainingL = currentFuel − predicted`. The app warns when projected fuel drops below 15 % of the tank (configurable per bike). "~X km more" uses **P90 consumption**, the conservative side.
- **Fuel stop planner**: candidates are fuel Places within a 5 km corridor. Fewest stops, then least detour, keeping P90 arrival fuel ≥ reserve (D-043; was greedy). Detour cost comes from the routing provider online. Offline it's straight-line × 1.4, shown with the label «تخمینی». If there's no feasible plan, the app says so plainly and shows where you'd hit reserve.
- **Calibration**: each full-to-full fill-up gives `k = actualL / predictedL` over that odometer interval. Predicted liters come from recorded rides in the interval, with the bike's "mixed riding" baseline for unrecorded km. The personal factor is `k̂ = (n·k̄ + 2·1.0)/(n + 2)`, which shrinks toward 1 for small n. Values with k outside [0.6, 1.6] are rejected as probable log errors. The bike stays labelled «کالیبره نشده» until n ≥ 2 and at least 300 km are logged. Once calibrated, the range width comes from the observed spread of k.
- **Defaults honesty**: tank capacity and mass come from manufacturer spec sheets (cited in seed). CdA, Crr and η aren't published by manufacturers, so they're labelled `paramSource: estimate` and shown as «تخمین مهندسی» in the UI.
- **Tests**: dimensional sanity, monotonicity (more mass, head-wind, climb or speed means more fuel), symmetry checks, flat-road plausibility bands per bike, determinism of the MC seed, and a fill-up calibration convergence test.

## 5. Difficulty model (`packages/models/difficulty`)

Eight normalised sub-scores in [0,1], each from a documented piecewise-linear curve: distance, elevation gain, max sustained grade (≥500 m window), curvature (Σ|Δheading| per km), unpaved share, max altitude, remoteness (max distance to the nearest fuel, medical or settlement point along the route) and season/weather risk (month × altitude band, plus the forecast when known).

```
score = 1 + 9 · clamp( Σ wᵢ·sᵢ  +  0.15·max(sᵢ) , 0, 1 )      → rounded to 0.5
```

The max term stops one brutal feature from averaging away. The weights are an **explicit heuristic**, stored in config, and admin-tunable later. The output includes the breakdown, so the admin can see _why_ a route scored 7. The admin `difficultyOverride` always wins. The UI shows «رسمی: ۷ · خودکار: ۶٫۵».

## 6. Weather along route & ride score

- Samples every 10 km or every 15 min of ETA, whichever is denser, capped at 60 points. Each point gets the hourly forecast at _its_ ETA, batched into multi-coordinate requests **[verify Open-Meteo multi-location support, M3]**. Cached in Redis by 0.1° cell and hour.
- Thresholds live in `packages/models/weather` (documented, unit-tested). Example alerts: gusts ≥ 50 km/h, precip-prob ≥ 60 %, temp ≤ 3 °C (ice risk on passes), visibility < 1 km. The worst three segments are highlighted on the map and elevation chart.
- **Daily ride score (0–100)** for the rider's location or a chosen trip: a rule-based penalty sum with each reason shown, e.g. «باد شدید بعدازظهر». It isn't an ML black box.
- The weather snapshot is stored with the trip pack and shows its age. It's never presented as current when stale.

## 7. Offline strategy

| Capability                                    | Offline in v1?                                                                                                                                                                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Basemap in downloaded province packs          | ✅                                                                                                                                                                                                                                                               |
| Search places/settlements in downloaded packs | ✅ SQLite FTS5 with Persian normalisation (ي→ی، ك→ک، ZWNJ, diacritics, digits)                                                                                                                                                                                   |
| View saved trips, trip packs, POIs, fuel plan | ✅                                                                                                                                                                                                                                                               |
| Turn-by-turn along a pre-planned route        | ✅ maneuvers + voice clips are in the pack                                                                                                                                                                                                                       |
| Off-route handling                            | ✅ "return to route" guidance to the nearest route point. ❌ No new route offline in v1 (approved). The app says so explicitly («مسیر تازه آفلاین ممکن نیست») and queues the leg in `PlannedTrip.pendingLegs`; the leg is planned automatically once back online |
| Ride recording, SOS                           | ✅ on the phone only (D-048); rides are not uploaded. Riders who agree send day, distance and time (D-055)                                                                                                                                                       |
| Fuel log                                      | ✅ waits on the phone, sent when online                                                                                                                                                                                                                          |
| Hazard report                                 | ✅ queued in outbox (M6)                                                                                                                                                                                                                                         |
| Weather                                       | snapshot only, age shown                                                                                                                                                                                                                                         |
| Signed-in session                             | ✅ **v1 requirement** (D-029): with a stored refresh token, an offline launch opens offline mode, never sign-in. It reconciles when the API answers. See `docs/OFFLINE-SESSION.md`                                                                               |

---

## 8. Milestones & acceptance criteria

Each milestone ends with `pnpm lint && pnpm typecheck && pnpm test` green, a commit and a 5-line summary. From M1 on, every milestone is split into:

- **(a) container-verifiable work** that ends green in CI;
- **(b) a short device checklist** with expected results in `docs/manual-tests/Mx.md`.

Acceptance criteria that only a device can show (RTL rendering, GPS, background, SMS, TTS) are never claimed as met until the owner reports the checklist results.

### M0 — Foundations & spikes

- Monorepo (pnpm 10, Turborepo, Node 22 LTS ≥ 22.12), shared lint/TS config, Vitest wired in all packages (Jest for mobile, D-017). **Status: done, see M0 summary in DECISIONS.md.**
- `infra/docker-compose.yml`: PostGIS, Redis, MinIO. `.env.example` with every variable documented.
- Prisma schema for the full domain + first migration. API boots with `/health` and an OpenAPI page.
- All provider interfaces + mocks + env-based selection, with a contract test suite each implementation must pass.
- `packages/shared`: Persian digits/normalisation, Jalali formatting, phone normalisation, i18n skeleton (fa primary, en scaffold).
- `docs/DECISIONS.md` seeded with the D-xxx decisions from this plan. README for Windows (Docker Desktop, pnpm, one command `pnpm dev`).
- **Spikes (manual, results recorded):** (a) MapLibre RN renders a local PMTiles file on an Android dev build with correctly shaped Persian labels; fallback is MBTiles or MapLibre OfflineManager against our tile URL. (b) op-sqlite + FTS5 is available in the Expo dev client. (c) Neshan API capabilities match §2.2.
- **Accept:** clean clone → `pnpm i && pnpm dev` runs api + admin against Docker; CI-equivalent script green; spike results documented.

### M1 — Auth, profile, garage, admin skeleton

- Phone OTP (Iranian numbers, Persian/Latin digit input, rate limits, hashed codes, mock SMS), JWT access + rotating refresh.
- Mobile shell: RTL, Vazirmatn font, Persian digits, Jalali dates, theme for daylight, onboarding, profile (weight, emergency contacts).
- Motorcycle catalog (seed ≥5 models) and garage: add/edit bike, luggage, tank override.
- Admin: OTP login, RBAC guard (superadmin/editor/moderator), audit-log middleware on every admin mutation, motorcycle catalog CRUD.
- **Status: (a) done in CI; (b) pending device run (`docs/manual-tests/M1.md`).**
- **Accept:** sign up on Android emulator with mock OTP; add an R1250GS to the garage; admin editor edits catalog defaults and the audit log shows before/after; RBAC tests prove a moderator can't edit the catalog.

### M2 — Map, POIs, offline packs, offline search

- **Split (owner decision):**
  - **M2a** (server, admin, data; container-verifiable): **(a) done in CI**; (b) is in `docs/manual-tests/M2a.md`.
  - **M2b** (map screen, POI layer and filters, on-device pack download/resume/delete with storage display, FTS5 search on the device) **built; screens pass on an Android emulator (D-042), not yet on a phone.** The list for a phone is in `docs/manual-tests/M2b.md`.
- Map screen: location, heading, speed, follow mode, large controls. POI layer with category filters, verified badge, seed badge.
- Admin POI CRUD: categories, photos (upload → thumbnails job), opening hours, phone, price range, verified + internal tested note (required).
- Offline packs: server catalog of province packs with exact sizes; mobile download/resume/delete with storage shown; POI + settlement index per pack into SQLite FTS.
- Seed: ≥50 POIs. Fuel stations, hospitals and settlements come from OSM (ODbL attribution). As built: 85 real OSM places via the Protomaps basemap (D-037). There are no curated `source: seed` attractions yet.
- **Accept:** in airplane mode on the emulator, the downloaded Gilan pack renders and «ماسوله» is found by search (also with Arabic ي/ك spellings); admin can mark a place verified only with a tested note.

### M3 — Trip planning: route, elevation, difficulty, fuel, weather

Split by the owner: **M3a** mock-only (models, planner API, app screens, saved trips, share link) and **M3b** real adapters (Neshan routing + geocoding, Open-Meteo weather + elevation).

- A→B + waypoints; ADV options: prefer curvy, allow/avoid unpaved, avoid highways (motorways always excluded, see Q4). Alternatives are re-ranked by curvature/unpaved score from `RoadAttributesProvider`.
- Elevation profile chart, distance, ETA (from our speed profile, not the provider's car ETA), difficulty with breakdown.
- Fuel planner: current fuel input (big slider in eighths of a tank, no typing), P10–P90 consumption, reserve warning, "~X km more", fuel stops with detour and ETA, uncalibrated badge.
- Weather sampling, alerts, worst segments, daily ride score.
- Saved trips, share link (public read-only web page served by API/admin), offline trip pack.
- **Accept:** with mocks, planning Tehran→Chalus→Ramsar returns route + elevation + difficulty + fuel plan + weather. The fuel model test suite is green. A trip pack opens in airplane mode. A scenario where no fuel plan is feasible is reported honestly.

### M4 — Turn-by-turn navigation

Split (owner, 2026-12-23): **M4a** is everything below on the mock routing, with text and text-to-speech only. **M4b** is rerouting through the real Neshan API, once a key exists.

- Maneuver list from the provider, mapped to Persian phrases; clip-based voice engine (distance buckets «۵۰۰ متر دیگر، به راست بپیچید»); full-screen glanceable nav UI; screen-on; mute button.
- Off-route detection (distance > 40 m for > 5 s, with heading check). Online reroute via provider; offline, "return to route" guidance plus the honest message «مسیریابی جدید آفلاین در دسترس نیست».
- **Accept:** simulated GPS replay (fixture track) on the emulator triggers the correct prompts in order and a reroute. Unit tests cover the maneuver/distance announcement scheduler. A manual on-road checklist is provided.

### M5 — Ride recording, fuel calibration, safety

Split (owner, 2026-12-24): **M5a** is everything a container and the emulator can check: stats engine, auto-stop, saved ride, GPX, picture card, fill-ups and calibration, SOS screen, recording service with a replayed track. **M5b** is only for a phone and stays a checklist: GPS with the screen off, crash detection with its 30 s countdown, handing over to the SMS app, and the battery-killer guide.

- Background tracking (Android foreground service notification), pause/resume, auto-stop after >3 min stationary, live stats (distance, elapsed, moving, avg/max, elevation gain with hysteresis, estimated fuel).
- Saved ride: map + elevation chart, GPX export (file share), shareable summary image card.
- Fill-up logging → calibration factor; uncalibrated/calibrated display.
- SOS screen: big coordinates (decimal + Persian digits), one tap opens a prefilled SMS to emergency contacts (works without data). Optional crash detection (accelerometer spike + no motion → 30 s countdown → SOS screen). Safety disclaimer on first run and on the SOS screen.
- **Accept:** a GPX replay produces stats matching a reference within tolerance (unit tests on the stats engine). GPX validates against the GPX 1.1 schema. Background tracking, SMS and crash detection come with a **manual device checklist**, explicitly not claimed as verified by me.

**After M5** the v1 surface is complete except M4b (real Neshan routing), the live verifications, and M6, which is still the last v1 milestone (owner, 2026-12-24): curated routes, reviews, hazards, moderation and analytics. The two sections below are its two halves; the second was called M7 before.

### M6 — first half: curated routes & reviews

Built as **M6a** (D-054). What needs a phone or a native reader is in `docs/manual-tests/M6.md`.

- Admin route editor (MapLibre GL JS + draw tool): draw or import GPX, photos, tags, auto difficulty + override, draft/published. Seed ≥10 routes.
- Mobile: curated route list/detail with photos, difficulty (official + auto), reviews, "ride this route" → trip planner.
- Reviews (1–5, text, optional photo) on routes and places, pending moderation, visible after approval.
- Moderation queue for reviews and photos (approve/reject, audited).
- **Accept:** Playwright E2E covers publishing a route with photos, marking a place verified, and approving/rejecting a review. On the emulator, a rider rates a place and sees the rating appear only after approval.

### M6 — second half (was M7): hazards, user moderation, analytics, v1 sign-off

Built as **M6b** (D-055). The walkthrough and the review of §10 are in `docs/manual-tests/M6.md`.

- Hazards: big-icon picker + optional recorded voice note, map display, decay per type, confirm/deny by riders nearby. The checkpoint type stays behind a flag, off and not shipped.
- Hazard moderation, suspend/ban users, audit log viewer.
- Dashboard + analytics (DAU, rides, km, popular routes).
- **Accept:** the full v1 Definition of Done walkthrough passes on emulator + admin with mocks; all suites green; the pre-launch blocker list (§10) is reviewed.

### M7: free app, ads and sponsored places

Owner's decision of 2026-12-26: no subscription. Built as **M7** (D-056); the list for a phone is in `docs/manual-tests/M7.md`, the data the app handles in `docs/DATA-SAFETY.md`.

- Subscription, payment and the premium screen removed; every route is open; the editorial badge is `verified`.
- Labelled text ads on five static pages; sponsored places with label and dates; admin pages, counts and analytics.
- **Accept:** on the emulator an ad is labelled and counted on a route page, there is none on the map, ride, SOS and hazard screens, and a sponsored place is marked online and offline. Playwright covers selling, counting and removing both.

### M8: account deletion

Built as **M8** (D-057), asked for by Google Play. The list for a phone is in `docs/manual-tests/M8.md`.

- `DELETE /me`, a page in the app, and the web page `/account/delete` for who has no app.
- **Accept:** after deleting, no table holds the rider's id, number or name except the scrubbed audit log, the files are gone, and the emulator ends at sign-in with only the maps left.

### M9: web panels (W1–W5)

Built as **M9** (D-058), one branch and one PR per slice. Mocks until the Neshan key arrives; what needs it is marked unverified.

- **W1, public web:** `apps/web`, map, search, places, curated routes, shared trips, SEO, labelled ads and sponsors.
- **W2, planner and riders:** trip planner without an account, sign-in by SMS, saved trips and sharing, the same slugs as the phone.
- **W3, businesses:** account, claim or add a place with evidence, answers to reviews; the queues in the admin.
- **W4, sponsorship:** packages, campaigns, test payment, daily numbers, review and caps in the admin.
- **W5:** documents, a full Playwright pass, the verification checklist (`docs/manual-tests/README.md`, tour in `W5.md`).
- **W6, launch rules:** packages, all limits in the admin, proof of ownership, disputes, SMS after a decision (D-062).
- **W7, real payment:** Zarinpal adapter, refunds and credit, terms page. Real money stays off in production until it is tested live.
- **W8, before launch:** days left expire after twelve months, the terms are marked as a draft, Neshan is locked like Zarinpal, the flaky web test is explained and fixed.
- **D1 to D5, one design for all surfaces** ([DESIGN](./design/DESIGN.md), D-065): D1 tokens, glass, icons, drawings and a gallery for developers; D2 the map; D3 the app; D4 web and business panel; D5 admin. The look only.
- **M9, phone preview** (D-070): M9a preview mode of the app and the web pages; M9b `pnpm preview:serve`, one command on a computer; M9c the APK as a GitHub pre-release, and the checklist for the first session on a phone.

Rough size: M0 small, M1–M2 medium, M3 large (core value), M4–M5 medium/large, M6 two medium halves.

---

## 9. Dependencies needing approval (outside the named stack)

Approving this list now means I won't need to ask milestone by milestone. Anything else I'll ask about first.

| Package                                                                                                                                    | Why                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `@maplibre/maplibre-react-native`, `maplibre-gl`, `pmtiles`                                                                                | named stack (listed for completeness)                                                   |
| `jalaali-js`                                                                                                                               | Jalali conversion; Hermes `Intl` persian-calendar support is unreliable **[verify M0]** |
| `@turf/*` (selected modules only)                                                                                                          | boring, well-maintained geo ops (buffer/corridor, nearest point)                        |
| `@fastify/jwt`, `@fastify/rate-limit`, `@fastify/multipart`, `@fastify/cors`, `fastify-type-provider-zod`, `@fastify/swagger`              | API plumbing                                                                            |
| `argon2` or Node `crypto.scrypt` (prefer built-in)                                                                                         | OTP hashing                                                                             |
| `expo-speech`, `expo-sms`, `expo-sensors`, `expo-file-system`, `expo-sharing`, `expo-keep-awake`, `expo-audio` (replaces `expo-av`, D-047) | voice, SOS, crash detection, GPX, keep-awake, hazard voice clip                         |
| `react-native-svg`                                                                                                                         | elevation chart and summary card (hand-rolled, no chart lib)                            |
| `react-native-view-shot`                                                                                                                   | render summary card to image                                                            |
| `terra-draw` (+ maplibre adapter)                                                                                                          | admin route geometry editor                                                             |
| `recharts`                                                                                                                                 | admin analytics charts                                                                  |
| `sharp`                                                                                                                                    | photo thumbnails in API job                                                             |
| `@aws-sdk/client-s3`                                                                                                                       | `StorageProvider` real impl (S3-compatible)                                             |
| Vazirmatn font (OFL)                                                                                                                       | Persian UI font                                                                         |

Tooling (not runtime): `osmium`/`osm2pgsql` and `pmtiles` CLI for data prep scripts. These are documented and optional, since they're only needed to rebuild data, not to run the app.

---

## 10. Risks

| #   | Risk                                                                                                                        | Impact                                              | Mitigation                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Offline routing**: no provider gives on-device routing; Valhalla is out of scope                                          | Requirement 6 only partly met                       | v1: offline nav along cached routes + return-to-route; interface ready for Valhalla. Decision needed (Q2)                                                                  |
| R2  | Routing APIs don't expose curvy/unpaved preferences                                                                         | ADV profile could be fake                           | Re-rank provider alternatives with our OSM road attributes; when there's only one alternative, say "preference couldn't be applied" instead of pretending                  |
| R3  | Persian TTS isn't on iOS and is inconsistent on Android                                                                     | Voice guidance is a hard requirement                | Pre-recorded clip set recorded by a native speaker: v1 starts with ~40–50 phrases + separate number words, full set later. TTS only as fallback                            |
| R4  | Open-Meteo free API is licensed for **non-commercial** use                                                                  | Legal issue at launch                               | **PRE-LAUNCH BLOCKER** (approved): free tier in dev only; buy the commercial plan or self-host Open-Meteo before launch. It sits behind an interface either way            |
| R5  | Sanctions / geo-blocking: Expo EAS, Google FCM, Apple services, npm mirrors may be restricted from Iran; internet shutdowns | Builds, push and deploys break                      | Local Android builds (`expo run:android` / `eas build --local`), no hard dependency on EAS/FCM; offline-first covers shutdowns; host choice (Q3)                           |
| R6  | Background GPS killed by OEM battery managers (Xiaomi, Samsung, Huawei)                                                     | Lost ride data                                      | Foreground service, in-app battery-optimisation guide, gap detection in track; manual device checklist                                                                     |
| R7  | SMS can't be sent silently on iOS; Android `SEND_SMS` is Play-restricted                                                    | "SOS sends SMS" needs one tap                       | Prefilled composer, one big tap; documented in disclaimer (D-010)                                                                                                          |
| R8  | MapLibre Native PMTiles support / Persian label shaping in RN wrapper                                                       | Map offline story                                   | M0 spike with two fallbacks (MBTiles, OfflineManager)                                                                                                                      |
| R9  | Seed data realism vs "never fabricate"                                                                                      | Trust                                               | OSM-derived POIs with attribution; curated routes along real, well-known roads with `source: seed` badge; geometry generated from real road data, never hand-drawn guesses |
| R10 | Checkpoint (ایست بازرسی) hazard reporting may be legally/politically sensitive                                              | Store/legal risk                                    | Build behind a feature flag defaulting **off** until you confirm (D-011)                                                                                                   |
| R11 | Fuel model parameters are estimates                                                                                         | Over-confident UI                                   | Range display, P90 planning, explicit «تخمین مهندسی» and «کالیبره نشده» labels                                                                                             |
| R12 | 10-minute Windows setup includes a native Android build                                                                     | Mobile first build is slower (Android SDK download) | 10 min target covers api+admin+seed; mobile gets a separate "first build ~20–30 min" section, honestly stated                                                              |

---

## 11. Decisions taken provisionally (move to DECISIONS.md in M0)

- **D-001** Fastify over NestJS.
- **D-002** Neshan for geocoding + routing. Doc check done: motorcycle profile and alternatives exist, no option to avoid آزادراه (D-046).
- **D-003** Android is the primary target; iOS must compile but isn't release-tested in v1 (pending Q1).
- **D-004** Offline packs = predefined province packs with exact sizes; custom bbox later.
- **D-005** Admin auth reuses phone OTP; roles on `User`. No separate password store.
- **D-006** OSM Iran extract imported to PostGIS for road attributes, POIs and settlements (ODbL attribution in app "About" and on map).
- **D-007** Hazard "voice input" in v1 = big category icons + optional recorded audio note. No Persian speech-to-text (no reliable offline Persian STT).
- **D-008** Hazards visible immediately (pending), everything else waits for approval.
- **D-009** Motorcycles are prohibited on Iranian freeways (آزادراه); motorways are excluded in every profile. The "avoid highways" toggle covers expressways (بزرگراه) (pending Q4).
- **D-010** SOS SMS uses the OS composer (one tap), never silent send.
- **D-011** Checkpoint hazard type behind a flag, default off.
- **D-012** No fuel prices anywhere in v1. Fuel types at stations stay "unknown" unless an admin verifies them.

### Rider vocabulary (UI glossary, enforced in i18n review)

باک (tank) · ذخیره (reserve) · زین (saddle) · خاکی (dirt/unpaved) · آسفالت · پیچ · گردنه (pass) · آفرود · کمربندی (ring road) · جایگاه سوخت / پمپ‌بنزین · بار (luggage) · ترک‌نشین (pillion).

---

## 12. Answers to the blocking questions (2026-12-20)

1. **Platform**: Android-first. iOS must compile but isn't release-tested in v1. → D-003
2. **Offline routing**: offline navigation along pre-planned routes + return-to-route; no on-device router in v1. `RoutingProvider` stays Valhalla-ready, the "new route offline unavailable" message is explicit, and legs are queued for planning once online. → D-013
3. **Hosting/keys**: API in an Iranian DC (ArvanCloud). The owner will obtain Neshan and Kavenegar keys; mocks until then. All foreign assets are bundled or mirrored (§1.6). Open-Meteo free tier in dev only; commercial plan or self-host is a pre-launch blocker (R4). → D-014
4. **Legal routing**: آزادراه excluded in every profile; "avoid highways" = بزرگراه. The checkpoint hazard stays behind a flag, default off, **not shipped in v1**. → D-009, D-011
5. **Data/voice**: OSM Iran extract under ODbL with attribution, approved. A native speaker is available. Start with **~40–50 phrases plus separate number words**; the full set comes later. (Note: `download.geofabrik.de` / `build.protomaps.com` were still blocked by this cloud session's network policy when M0 ran. See DECISIONS D-016.)
