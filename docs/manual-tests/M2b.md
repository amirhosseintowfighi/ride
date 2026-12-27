# M2b: checklist

Map screen, places and filters, offline packs on the phone, offline search.

## (a) Verified in CI (Node, no device)

- Download (`apps/mobile/__tests__/packs.test.ts`): ranges, resume after a killed app, pause and resume, checksum mismatch deletes the file, 410/200/short answers write nothing, no space, update keeps the old version until the new one is complete, delete during a download.
- Screens (`mapScreens.test.tsx`, real routes, MapLibre replaced by a stand-in): style reads only the local file, attribution, category filters, search with a partial name, unknown fuel type, permission before location, unreadable index, storage display, delete needs a confirmation.
- Queries: the shared SQL runs on a real pack index (`apps/api/src/packs/indexDb.test.ts`, `data.itest.ts`).
- Offline account: last known name and bike without coverage, wiped on sign-out.

The stand-in proves what we hand to MapLibre, **not** that it draws.

## (a2) Verified on Android 14 emulators in CI (D-042)

The shipped screens with the real API and the real Gilan rectangle (17,029,130 bytes), on three fresh emulators:

| Step                                | Result                                                  |
| ----------------------------------- | ------------------------------------------------------- |
| Sign in with a mock OTP, onboarding | works                                                   |
| Coverage and source notes           | shown before the download button                        |
| Download, check and install         | 13 to 19 s in total, from a server on the same machine  |
| Checksum of the whole pack          | 0.24 to 0.27 s native (the old JS version: 8 to 13.5 s) |

Then in airplane mode, with the API unreachable:

| Step            | Result                                                                 |
| --------------- | ---------------------------------------------------------------------- |
| Restart the app | still signed in, name kept                                             |
| Map             | joined Persian labels (counted in pixels, and seen in the screenshots) |
| Fuel filter     | all fuel dots disappear                                                |
| Search «ماسوله» | 4 results                                                              |
| Place card      | opens from search, and by tapping the dot                              |

Not covered there: typing on a Persian keyboard (search was opened with a link), real download speeds, resuming after losing signal, location, and how smooth the map is.

From an emulator, 2026-12-24 ([CI run 51526725418](https://github.com/amirhosseintowfighi/ride/actions/runs/51526725418), job `screens-1`): installed pack, then map, search and place in airplane mode.

![Offline pack, map, search and place](../evidence/M2b-offline-map.jpg)

## (b) Device checklist: built, not verified on a device

Setup: build the pack (`data/README.md`, «approximate area») with `--publish`, start the API with `TILE_PROVIDER=pmtiles` and `API_HOST=0.0.0.0`, and point the app at it (`M1.md` setup).

A pack published before the coverage note existed must be built and published again; the app no longer reads it.

Reference pack: build 20261220, version `20261221-2fdebe2f`, 17,028,885 bytes, 61 places, 2,975 settlements.

1. [ ] «نقشه‌های آفلاین» lists the pack with its size and the free space. Download it. Note the time.
2. [ ] During a second download: turn on airplane mode → the message says the bytes are kept → turn it off → «ادامه‌ی دانلود» continues, not from zero. Repeat, but kill the app instead.
3. [ ] **Airplane mode:** the map draws with joined, right-to-left Persian labels in Vazirmatn. Pan and zoom from the whole area to street level; note any stutter.
4. [ ] **Airplane mode,** typed on the phone's Persian keyboard: «ماسوله», «ماسو» and «لاهيجان» (Arabic ي) are found, and choosing one flies there.
5. [ ] Filters hide and show places. Tapping a place opens its card, and «تماس» opens the dialler.
6. [ ] «موقعیت من» asks for permission, then follows with heading. Speed matches the bike's within reason (outdoors, moving). Dragging the map stops following.
7. [ ] Buttons and filter chips are easy to hit with gloves and readable in sunlight.
8. [ ] Delete asks first, frees the space, and the map returns to its empty state.
