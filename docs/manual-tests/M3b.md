# M3b: checklist

Real routing and place search (Neshan), weather and elevation (Open-Meteo). Background: D-046.

## (a) Verified in CI (no network)

- `realAdapters.test.ts`: all four adapters pass the same contract suites as the mocks, against stand-ins for the documented formats. Also error codes, bad keys, quotas, short or strange answers, the car fallback, and one recorded real weather answer.
- `trips.itest.ts`: routes on roads named آزادراه are refused, and an unchecked route says so.

## (b) Not verified: needs the real services

Mocks stay the default until these pass.

1. [ ] One shot, about ten calls: search, reverse and routing, whether the motorcycle type and alternatives are accepted, what the آزادراه rule drops, and the response times.
   ```bash
   NESHAN_API_KEY=... pnpm --filter @ride/api providers:check --save
   ```
   Or start the workflow "Providers check (live)" by hand in GitHub Actions, with the repository secret `NESHAN_API_KEY`. GitHub only offers it once the file is on the default branch. `--save` writes the real answers to `apps/api/src/providers/fixtures/neshan/`; commit them and record the outcome in D-046.
   The full contracts, Open-Meteo included: `pnpm --filter @ride/api test:live`.
2. [ ] Set `ROUTING_PROVIDER=neshan`, `GEOCODING_PROVIDER=neshan`, `ELEVATION_PROVIDER=open-meteo` and `WEATHER_PROVIDER=open-meteo`, and plan Tehran → Chalus → Ramsar. No «نمایشی» label is left, and the credits are at the bottom.
3. [ ] Plan Tehran → Chalus: no route uses آزادراه تهران - شمال. Check the line on the map.
4. [ ] Compare the highest point with a known one (Kandovan tunnel, about 2,700 m).
5. [ ] Search for a place outside the downloaded map, for example «چابهار».
6. [ ] Read Neshan's terms: is caching a saved route allowed, and what credit do they want?
