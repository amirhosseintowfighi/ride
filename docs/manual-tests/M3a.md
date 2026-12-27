# M3a: checklist

Trip planning with **mock** routing, elevation and weather. Real adapters are M3b.

## What is real and what is mock

| Part                                                            | State                                                       |
| --------------------------------------------------------------- | ----------------------------------------------------------- |
| Fuel, difficulty, speed, weather-alert and stop-planning models | real code; the bike's CdA, Crr and efficiency are estimates |
| Route line, distance, turns                                     | **mock**: straight lines between the points                 |
| Elevation                                                       | **mock**: a synthetic surface                               |
| Weather                                                         | **mock**: fixed values                                      |
| Road class and surface                                          | real code, but no real region has data yet (D-045)          |
| Fuel stations and places                                        | the 85 seeded OSM places, not every station                 |
| Saving, offline trips, share link                               | real                                                        |

The app and the share page label the three mock parts on every plan.

## (a) Verified in CI (no device)

- Models: `packages/models` (150 tests) and `packages/geo`.
- API: `apps/api/src/trips.itest.ts` on PostGIS and Redis: Tehran → Chalus → Ramsar, alternatives, آزادراه refused, road data inside and outside a region, fuel stops and no feasible stop, services failing, saving, privacy between riders, share page.
- App: `apps/mobile/__tests__/tripScreens.test.tsx` with real routes and stand-ins for the map: planning, offline message, fuel re-planned on the phone, saved trips offline, sharing, delete. Trip files on a real disk: `packDisk.test.ts`.
- Android emulator, three fresh ones per run (`scripts/emulator-screens.sh`), mock providers and the real API: Tehran → Chalus → Ramsar is planned, every screenful is checked for text past the edges or over other text, and distance, time and difficulty show without scrolling. Fuel, elevation, weather and the mock notes are there. The saved trip opens in airplane mode after the app is killed. The points come from a link, because adb can't type Persian.

## (b) Device checklist: not verified on a real phone

1. [ ] Plan a trip from «برنامه‌ریزی سفر» with two places from the downloaded map. The blue line is drawn on the map.
2. [ ] The elevation chart starts on the right («شروع») and is readable in sunlight.
3. [ ] The bottom of a long plan scrolls smoothly, including when a finger starts on the map.
4. [ ] Save it, turn on airplane mode, kill the app, open it again: «سفرهای من» opens the trip with map, chart and fuel.
5. [ ] In airplane mode, changing «بنزین در شروع» updates the stops at once.
6. [ ] «فرستادن لینک» opens Android's share sheet, and the page opens in a browser on another phone.
7. [ ] «جای فعلی من» asks for permission and fills in the start (outdoors).
