#!/usr/bin/env bash
# Import the settlements of a rectangle from a Protomaps basemap, for when no .osm.pbf is available.
#   data/osm/import-area.sh <basemap.pmtiles path|url> <area-key> <persian name> <west,south,east,north>
# The area is stored as a pack region WITHOUT an administrative boundary (osmRelationId is null).
# Needs: go-pmtiles (PMTILES_BIN), ogr2ogr (GDAL ≥ 3.8), psql, DATABASE_URL. See data/README.md and D-040.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
usage="usage: import-area.sh <basemap> <area-key> <persian name> <west,south,east,north>"
basemap="${1:?$usage}" key="${2:?$usage}" name="${3:?$usage}" bbox="${4:?$usage}"
db="${DATABASE_URL:?DATABASE_URL is required}"
db="${db%%\?*}"
pmtiles="${PMTILES_BIN:-pmtiles}"
zoom="${ZOOM:-14}"
num='-?[0-9]+(\.[0-9]+)?'
[[ $bbox =~ ^$num,$num,$num,$num$ ]] || { echo "bad bbox: $bbox" >&2; exit 1; }
[[ $key =~ ^[a-z0-9-]+$ && ! $key =~ ^ir-[0-9]+$ ]] || {
  echo "bad area key: $key (ir-NN is reserved for real province boundaries)" >&2
  exit 1
}
IFS=, read -r west south east north <<<"$bbox"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# One zoom only: GDAL 3.8 fails on multi-zoom extracts ("Non increasing tile_id").
"$pmtiles" extract "$basemap" "$tmp/area.pmtiles" --bbox="$bbox" --minzoom="$zoom" --maxzoom="$zoom" --quiet
data_at="$("$pmtiles" show "$tmp/area.pmtiles" | sed -n 's/^planetiler:osm:osmosisreplicationtime //p')"

psql "$db" -v ON_ERROR_STOP=1 -q -c 'CREATE SCHEMA IF NOT EXISTS osm_import'
ogr2ogr -f PostgreSQL "PG:$db" "$tmp/area.pmtiles" places -oo ZOOM_LEVEL="$zoom" \
  -select 'mvt_id,kind_detail,name,name:fa,name:en,population' -t_srs EPSG:4326 \
  -nln osm_import.tile_places -overwrite -lco GEOMETRY_NAME=geom -lco LAUNDER=NO -lco SPATIAL_INDEX=NONE
psql "$db" -v ON_ERROR_STOP=1 -q -v key="$key" -v name="$name" -v data_at="$data_at" \
  -v west="$west" -v south="$south" -v east="$east" -v north="$north" -f "$here/merge-area.sql"
echo "OSM data timestamp: ${data_at:-unknown}"
psql "$db" -At -v key="$key" <<'SQL'
SELECT 'settlements in area ' || count(*) FROM "Settlement" s JOIN "Province" p ON ST_Intersects(s.point, p.geom)
WHERE p.key = :'key';
SQL
