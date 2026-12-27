# Data pipeline (optional to run)

Everything here is **optional for development**: `pnpm db:seed` already loads 85 real OSM places,
checked against the OSM API (D-037). Run this pipeline to import a full extract and to build offline packs.

Map data © OpenStreetMap contributors, **ODbL 1.0** (https://www.openstreetmap.org/copyright).
Every app screen and pack that shows this data must carry that line. Packs carry it in
`index.sqlite` (`meta.attribution`) and in the catalogue.

## Tools
| Tool | Version used | Install (Ubuntu / WSL) |
|---|---|---|
| osm2pgsql | 1.11 (flex output) | `sudo apt-get install osm2pgsql` |
| osmium-tool | 1.16 | `sudo apt-get install osmium-tool` |
| GDAL (`ogr2ogr`) | 3.8 (only for `import-area.sh`) | `sudo apt-get install gdal-bin` |
| psql | 16 | `sudo apt-get install postgresql-client` |
| go-pmtiles | v1.31.2 | `go install github.com/protomaps/go-pmtiles@v1.31.2` (binary: `go-pmtiles`, set `PMTILES_BIN=go-pmtiles`) |

On Windows, run these in WSL. The API and DB from the quick start are reachable at `localhost`.

## 1. OSM import (provinces, settlements, roads, places)
```bash
curl -fLO https://download.geofabrik.de/asia/iran-latest.osm.pbf
```
```bash
curl -fLO https://download.geofabrik.de/asia/iran-latest.osm.pbf.md5 && md5sum -c iran-latest.osm.pbf.md5
```
For production, copy the file into our own storage first and import from there (owner rule: mirror
foreign assets). Then:
```bash
DATABASE_URL=postgresql://ride:ride_dev_only@localhost:5432/ride data/osm/import.sh iran-latest.osm.pbf
```
- `data/osm/ride.lua` is the osm2pgsql flex style. It writes staging tables in schema `osm_import`.
- `data/osm/merge.sql` upserts into the app tables. The rules are in D-034: idempotent, and admin-edited places are never overwritten.
- The script prints row counts and the extract's replication timestamp, which is stored in `osm_import.import_meta` and copied into packs.
- The test (`apps/api/src/data.itest.ts`) runs the whole script on the synthetic `data/osm/test/fixture.osm` in a throwaway database.

### Without an extract: an approximate area
If the extract can't be downloaded, settlements can be read from the basemap tiles instead. This gives a labelled rectangle, not a province, and no roads (limits in D-040):
```bash
DATABASE_URL=postgresql://ride:ride_dev_only@localhost:5432/ride data/osm/import-area.sh https://build.protomaps.com/20261220.pmtiles gilan-bbox 'محدوده‌ی آزمایشی: گیلان و اطراف' 48.35,36.55,50.50,38.45
```
```bash
pnpm --filter @ride/api pack:build --region gilan-bbox --build 20261220
```

## Verify the place seed against OSM
```bash
pnpm --filter @ride/api seed:verify
```
It fetches every seeded `osmId` from `api.openstreetmap.org` in 3 batched, read-only requests and checks that each element exists, that its name and category (`ride.lua` rules) match, and that each node is within 25 m. It exits 1 on any mismatch. Behind an HTTPS proxy, set `NODE_USE_ENV_PROXY=1` (Node's `fetch` ignores `HTTPS_PROXY` otherwise). Last result: 85/85 after correcting 4 names (D-037).

## Rebuild the seeded routes
Only needed after a change in `apps/api/scripts/seed-route-specs.ts`. It downloads parts of a Protomaps build and AWS Terrain Tiles, takes about a minute, and writes `apps/api/src/seed/routes.json` (rules in D-054):
```bash
PMTILES_BIN=go-pmtiles pnpm --filter @ride/api seed:routes
```
Look at every line on a map before you commit it, for example in the admin's route editor.

## 2. Offline packs (one per province)
```bash
pnpm --filter @ride/api pack:build -- --region ir-01 --build 20261220 --maxzoom 14
```
```bash
pnpm --filter @ride/api pack:build -- --all --build 20261220 --publish
```
- `--build` is a Protomaps daily build id: tiles come from `https://build.protomaps.com/<build>.pmtiles` by HTTP range requests, never the whole planet. Use `--basemap <url-or-path>` for our own mirror.
- Each pack gets `tiles.pmtiles` (cut to the province boundary) and `index.sqlite` (places and settlements with an FTS5 index). Both have exact sizes and sha256 (D-035).
- Without `--publish`, files are uploaded and the DB row is written, but the pack is hidden from `GET /packs`. Use that to check a pack before riders see it.
- The packs are written to `STORAGE_PROVIDER` (local dir or S3). With `TILE_PROVIDER=pmtiles` the API lists them at `GET /packs`.
- Province keys come from the OSM import (`ir-01` … `ir-31`, from `ISO3166-2`). `SELECT key, "nameFa" FROM "Province"` lists them.

Size note: the Gilan rectangle (2.15° × 1.9°, z0–14) is 16.4 MB of tiles plus a 0.6 MB index. No pack cut to a
real province boundary has been measured yet, because there was no extract (D-037).

## Fixtures
- `data/osm/test/fixture.osm` is **synthetic** (province IR-99 «استان آزمون», which does not exist).
- `data/osm/test/basemap-fixture.pmtiles` is a real 4-tile cut (z9–10, 116 KB) of Protomaps build 20261220 over the fixture square (50.0–50.2 E, 36.0–36.2 N). © OpenStreetMap contributors (ODbL), tiles by Protomaps.

## 3. The country at a glance, for the public web
The web map draws the packs over one small map of all Iran (zoom 0–7, about 3 MB). Build it once, and again when the basemap should be newer:
```bash
PMTILES_BIN=go-pmtiles pnpm --filter @ride/api basemap:build --build 20261225
```
It goes to storage (`basemap/`). The web sees it within five minutes.
