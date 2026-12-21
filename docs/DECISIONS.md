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

## Before store upload (checklist)
Don't ship any of these by accident:
- [ ] Replace the placeholder Android `package` and iOS `bundleIdentifier` `app.rekab.ride` in `apps/mobile/app.json`. They can't be changed after the first upload.
- [ ] Confirm or replace the working name «رکاب» (`app.json` `name`, `packages/shared` i18n `app.name`, admin title) and clear the trademark.
- [ ] Open-Meteo commercial plan or self-hosting is in place (PLAN R4).
- [ ] Real SMS provider configured; boot guard passes with `NODE_ENV=production` (D-022).
- [ ] `HAZARD_CHECKPOINT_ENABLED=false` (D-011).
- [ ] OSM/ODbL attribution is visible on every map screen.
