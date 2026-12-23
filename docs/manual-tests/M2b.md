# M2b: checklist

Map screen, places and filters, offline packs on the phone, offline search.

## (a) Verified in CI (Node, no device)
- Download (`apps/mobile/__tests__/packs.test.ts`): ranges, resume after a killed app, pause and resume, checksum mismatch deletes the file, 410/200/short answers write nothing, no space, update keeps the old version until the new one is complete, delete during a download.
- Screens (`mapScreens.test.tsx`, real routes, MapLibre replaced by a stand-in): style reads only the local file, attribution, category filters, search with a partial name, unknown fuel type, permission before location, unreadable index, storage display, delete needs a confirmation.
- Queries: the shared SQL runs on a real pack index (`apps/api/src/packs/indexDb.test.ts`, `data.itest.ts`).
- Offline account: last known name and bike without coverage, wiped on sign-out.

The stand-in proves what we hand to MapLibre, **not** that it draws.

## (a2) Verified on an Android 14 emulator (D-042)
The shipped code, in airplane mode, with a 177 KB test pack served over `adb`: list → ranged download → sha256 → install → search with op-sqlite («قزوين» with Arabic ي finds «قزوین»). The map style draws a local pack with joined Persian labels.

The map and pack **screens** were not opened there, because they are behind sign-in.

Checksum speed (JS, development build, emulator): 0.5 to 2.5 seconds per MB. For the 17 MB Gilan pack that would be roughly 10 to 40 seconds. Item 1 below decides whether we need a native hash.

## (b) Device checklist: built, not verified on a device
Setup: build the pack (`data/README.md`, «approximate area») with `--publish`, start the API with `TILE_PROVIDER=pmtiles` and `API_HOST=0.0.0.0`, and point the app at it (`M1.md` setup).

Reference pack: build 20261220, version `20261221-2fdebe2f`, 17,028,885 bytes, 61 places, 2,975 settlements.

1. [ ] «نقشه‌های آفلاین» lists the pack with its size and the free space. Download it. Note the time, and how long «در حال بررسی سالم بودن فایل…» stays (JS sha256 over 17 MB).
2. [ ] During a second download: turn on airplane mode → the message says the bytes are kept → turn it off → «ادامه‌ی دانلود» continues, not from zero. Repeat, but kill the app instead.
3. [ ] **Airplane mode:** the map draws with joined, right-to-left Persian labels in Vazirmatn. Pan and zoom from the whole area to street level; note any stutter.
4. [ ] **Airplane mode:** «ماسوله», «ماسو» and «لاهيجان» (Arabic ي) are found, and choosing one flies there.
5. [ ] Filters hide and show places. Tapping a place opens its card, and «تماس» opens the dialler.
6. [ ] «موقعیت من» asks for permission, then follows with heading. Speed matches the bike's within reason (outdoors, moving). Dragging the map stops following.
7. [ ] Buttons and filter chips are easy to hit with gloves and readable in sunlight.
8. [ ] Delete asks first, frees the space, and the map returns to its empty state.
