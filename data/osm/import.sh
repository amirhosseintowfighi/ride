#!/usr/bin/env bash
# Import an OSM extract (.osm.pbf or .osm) into the app database.
#   data/osm/import.sh path/to/iran-latest.osm.pbf
# Needs: osm2pgsql ≥ 1.8 (flex), psql, DATABASE_URL (same as the API). See data/README.md.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
file="${1:?usage: import.sh <extract.osm.pbf>}"
db="${DATABASE_URL:?DATABASE_URL is required}"
db="${db%%\?*}" # psql/osm2pgsql don't accept Prisma's ?schema= query params

psql "$db" -v ON_ERROR_STOP=1 -q -c 'CREATE SCHEMA IF NOT EXISTS osm_import'
# --create replaces the staging tables on every run; app tables are only touched by merge.sql
osm2pgsql --create --output=flex --style="$here/ride.lua" --schema=osm_import --database="$db" "$file"
psql "$db" -v ON_ERROR_STOP=1 -q -f "$here/merge.sql"
# remember how fresh the data is; offline packs carry it (Geofabrik .pbf files have this header)
data_at=""
if command -v osmium >/dev/null; then
  data_at="$(osmium fileinfo -g header.option.osmosis_replication_timestamp "$file" 2>/dev/null || true)"
fi
psql "$db" -v ON_ERROR_STOP=1 -q -v data_at="$data_at" -v src="$(basename "$file")" <<'SQL'
CREATE TABLE IF NOT EXISTS osm_import.import_meta (
  imported_at timestamptz NOT NULL DEFAULT now(), data_at timestamptz, source text NOT NULL);
INSERT INTO osm_import.import_meta (data_at, source) VALUES (NULLIF(:'data_at', '')::timestamptz, :'src');
SQL
echo "OSM data timestamp: ${data_at:-unknown}"
psql "$db" -At -c "SELECT 'provinces ' || count(*) FROM \"Province\" UNION ALL SELECT 'settlements ' || count(*) FROM \"Settlement\" UNION ALL SELECT 'roads ' || count(*) FROM \"RoadSegment\" UNION ALL SELECT 'osm places ' || count(*) FROM \"Place\" WHERE source = 'osm'"
