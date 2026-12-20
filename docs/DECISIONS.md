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
