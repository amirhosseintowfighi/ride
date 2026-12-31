#!/usr/bin/env bash
# Real data for the emulator job: the seeded database and the published Gilan rectangle pack.
#   emulator-data.sh build <dir>    fills an EMPTY database and <dir>/storage, dumps to <dir>/db.dump
#                                   PREVIEW=1: with the sample place of the test server (D-070)
#   emulator-data.sh archive <dir>  packs both into <dir>/gilan-data.tar.gz for `pnpm preview:serve`
#   emulator-data.sh restore <dir>  loads that dump into another EMPTY database
# Needs DATABASE_URL; build also needs go-pmtiles (PMTILES_BIN), GDAL and psql.
set -euo pipefail
cmd="${1:?build|archive|restore}"
mkdir -p "${2:?dir}" && dir="$(realpath "$2")"
cd "$(dirname "$0")/../../.."
db="${DATABASE_URL:?}" && db="${db%%\?*}"
# pg_restore 17+ sets a parameter our PostgreSQL 16 doesn't have, and an older psql doesn't know
# \restrict; both would stop there
sql() { pg_restore --no-owner -f - "$dir/db.dump" | sed -E '/^SET transaction_timeout = 0;$|^\\(un)?restrict /d'; }
if [[ $cmd == archive ]]; then
  sql >"$dir/db.sql"
  tar -C "$dir" -czf "$dir/gilan-data.tar.gz" db.sql storage
  exit
fi
psql "$db" -v ON_ERROR_STOP=1 -q -f infra/postgres/20_drop_extra_extensions.sql
if [[ $cmd == restore ]]; then
  sql | psql "$db" -v ON_ERROR_STOP=1 -q -o /dev/null
  exit
fi
bbox=48.35,36.55,50.50,38.45
# Protomaps keeps only the last few daily builds, so take the newest one that exists
for back in 0 1 2 3 4 5; do
  build="$(date -u -d "-$back day" +%Y%m%d)"
  curl -sfI -m 20 -o /dev/null "https://build.protomaps.com/$build.pmtiles" && break
  build=""
done
[[ -n $build ]] || { echo "no Protomaps build found" >&2; exit 1; }
pnpm db:migrate
pnpm db:seed
[[ ${PREVIEW:-} ]] && pnpm --filter @ride/api seed:preview places
"${PMTILES_BIN:-pmtiles}" extract "https://build.protomaps.com/$build.pmtiles" "$dir/base.pmtiles" --bbox="$bbox" --maxzoom=14 --quiet
data/osm/import-area.sh "$dir/base.pmtiles" gilan-bbox 'محدوده‌ی آزمایشی: گیلان و اطراف' "$bbox"
LOCAL_STORAGE_DIR="$dir/storage" STORAGE_PROVIDER=local pnpm --filter @ride/api pack:build \
  --region gilan-bbox --build "$build" --basemap "$dir/base.pmtiles" --publish
rm "$dir/base.pmtiles"
pg_dump -Fc --no-owner --exclude-schema=osm_import "$db" -f "$dir/db.dump"
