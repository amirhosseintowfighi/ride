# M2a: checklist

M2a is the server and admin half of M2. **M2b** (map screen, POI layer and filters, on-device
pack download/resume/delete, FTS5 search on the device) starts only after the M0 device spike
report. None of it is claimed here.

## (a) Verified in CI (container)
- S3 storage contract against versitygw: put, get, stream, Range, stat, delete (`s3.itest.ts`).
- Places API: CRUD, bbox query, RBAC, audit rows, premium needs a tested note (Zod, API, DB CHECK), the tested note is never public, and an edited OSM row becomes `admin` (`places.itest.ts`).
- Photos:
  - EXIF/GPS stripped (checked on the stored bytes).
  - 415 for non-images and 413 over 10 MB.
  - Thumbnails come from the job (retry with backoff, then failed).
  - Pending photos are invisible to riders; rejecting needs a reason.
- OSM import on the synthetic fixture, run twice (idempotent), with admin edits kept (`data.itest.ts`).
- Pack build from the fixture:
  - exact bytes and sha256 per file, PMTiles v3 header, FTS search over the index;
  - `GET /packs`; 206 Range resume with `If-Range` reassembles to the same sha256;
  - 416, `HEAD`, 410 for a superseded version, and unpublished packs hidden.
- FTS normalisation: «ماسو» finds «ماسوله», and Arabic ي/ك spellings match (`indexDb.test.ts`, `shared.test.ts`).
- Seed: 85 OSM places, unique ids, inside Iran, served by `/places?bbox=` (`places.test.ts`, `places.itest.ts`). Comparison rules for `seed:verify` are unit-tested (`verifyOsm.test.ts`).
- Photos from phones: an EXIF Orientation=6 fixture comes out upright, portrait, with no orientation tag left (`photos.test.ts`; fails without `.rotate()`).
- Catalog form keeps the typed values after a rejected save (`catalog.spec.ts`; failed before the fix).
- Admin Playwright (`places.spec.ts`):
  - editor creates and edits a place (Persian digits), uploads a photo;
  - the moderator's reject needs a reason, approve makes the photo public, and the thumbnail appears;
  - the moderator is read-only on places, and the editor deletes the place;
  - premium is blocked without a tested note and the form keeps the input;
  - category add/delete, and a category in use can't be deleted.

## (b) Manual checks (not verifiable in the container)
1. [x] **Seed OSM ids.** Done 2026-12-21 with `seed:verify` against the live OSM API: 85/85 exist and match, after correcting 4 names (D-037). Re-run it before a release.
2. [ ] **Real import.** In WSL, download the Iran extract (`data/README.md` §1) and run `import.sh`. Expect about 31 provinces, thousands of settlements and roads, and an OSM data timestamp. Note the run time.
3. [ ] **Real pack (Gilan).** **Blocked here:** it needs the OSM import (boundary and settlements), and the extract can't be downloaded from the build environment (D-037). Steps: `pack:build -- --region <Gilan key> --build <recent build>`, without `--publish`. Record bytes and sha256 per file, run time, and `index.sqlite` place/settlement counts. Then `--publish` and fetch `GET /packs`.
4. [ ] **ArvanCloud.** Set `STORAGE_PROVIDER=s3` with real ArvanCloud credentials (not committed), run `storage:init`, upload a photo in the admin, and download a pack file through `/packs/...` with `curl -r 0-99`.
5. [ ] **Admin look.** Check RTL layout of the places, moderation and category pages on a laptop screen.
