-- Normalise osm_import.tile_places (Protomaps `places` layer, one zoom) into the app tables.
-- Idempotent. Called by import-area.sh. © OpenStreetMap contributors, ODbL 1.0.
BEGIN;

INSERT INTO "Province" (key, "osmRelationId", "nameFa", bbox, geom, "importedAt")
VALUES (:'key', NULL, :'name', ARRAY[:west, :south, :east, :north]::float8[],
        ST_Multi(ST_MakeEnvelope(:west, :south, :east, :north, 4326)), now())
ON CONFLICT (key) DO UPDATE SET
  "nameFa" = EXCLUDED."nameFa", bbox = EXCLUDED.bbox, geom = EXCLUDED.geom, "importedAt" = EXCLUDED."importedAt";

INSERT INTO "Settlement" ("osmId", kind, name, "nameFa", "nameEn", population, point, "importedAt")
SELECT DISTINCT ON (t.mvt_id)
       -- feature id = (type << 44) | osm id, type 1 = node (protomaps/basemaps FeatureId.java)
       'node/' || (t.mvt_id::bigint & ((1::bigint << 44) - 1)),
       t.kind_detail, t.name, nullif(t."name:fa", ''), nullif(t."name:en", ''),
       -- Protomaps fills in these exact values when OSM has no population (Places.java). They are
       -- not data, so they become unknown; a genuine round value is lost too, which is the safe side.
       CASE WHEN (t.kind_detail, t.population::int) IN
              (('city', 5000), ('town', 10000), ('village', 2000), ('hamlet', 200)) THEN NULL
            WHEN t.population > 0 THEN t.population::int END,
       t.geom, now()
FROM osm_import.tile_places t
WHERE t.mvt_id::bigint >> 44 = 1
  AND t.kind_detail IN ('city', 'town', 'village', 'hamlet')
  AND t.name <> ''
  AND ST_Intersects(t.geom, ST_MakeEnvelope(:west, :south, :east, :north, 4326))
ORDER BY t.mvt_id
ON CONFLICT ("osmId") DO UPDATE SET
  kind = EXCLUDED.kind, name = EXCLUDED.name, "nameFa" = EXCLUDED."nameFa", "nameEn" = EXCLUDED."nameEn",
  population = EXCLUDED.population, point = EXCLUDED.point, "importedAt" = EXCLUDED."importedAt"
-- rows from a full import know their province and keep it: tiles are the poorer source
WHERE "Settlement"."provinceKey" IS NULL;

CREATE TABLE IF NOT EXISTS osm_import.import_meta (
  imported_at timestamptz NOT NULL DEFAULT now(), data_at timestamptz, source text NOT NULL);
INSERT INTO osm_import.import_meta (data_at, source)
VALUES (NULLIF(:'data_at', '')::timestamptz, 'basemap tiles: ' || :'key');

COMMIT;
