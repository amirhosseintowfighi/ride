-- Normalise osm_import.* (written by ride.lua) into the app tables. Idempotent: safe to re-run.
-- Rows an admin has edited (source <> 'osm') are never overwritten (D-034).
-- © OpenStreetMap contributors, ODbL 1.0.
BEGIN;

-- provinces: key = ISO 3166-2 code, lowercased (e.g. IR-01 → ir-01)
INSERT INTO "Province" (key, "osmRelationId", "nameFa", "nameEn", bbox, geom, "importedAt")
SELECT lower(iso), relation_id, coalesce(name_fa, name), name_en,
       ARRAY[ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e)], geom, now()
FROM (SELECT DISTINCT ON (iso) *, ST_Extent(geom) OVER (PARTITION BY relation_id)::box2d AS e
      FROM osm_import.provinces ORDER BY iso, relation_id) p
ON CONFLICT (key) DO UPDATE SET
  "osmRelationId" = EXCLUDED."osmRelationId", "nameFa" = EXCLUDED."nameFa", "nameEn" = EXCLUDED."nameEn",
  bbox = EXCLUDED.bbox, geom = EXCLUDED.geom, "importedAt" = EXCLUDED."importedAt";

-- settlements, tagged with the province that contains them
INSERT INTO "Settlement" ("osmId", kind, name, "nameFa", "nameEn", population, "provinceKey", point, "importedAt")
SELECT 'node/' || s.node_id, s.place, s.name, s.name_fa, s.name_en,
       CASE WHEN s.population ~ '^[0-9]{1,9}$' THEN s.population::int END,
       (SELECT p.key FROM "Province" p WHERE ST_Contains(p.geom, s.geom) LIMIT 1),
       s.geom, now()
FROM osm_import.settlements s
ON CONFLICT ("osmId") DO UPDATE SET
  kind = EXCLUDED.kind, name = EXCLUDED.name, "nameFa" = EXCLUDED."nameFa", "nameEn" = EXCLUDED."nameEn",
  population = EXCLUDED.population, "provinceKey" = EXCLUDED."provinceKey", point = EXCLUDED.point,
  "importedAt" = EXCLUDED."importedAt";

-- roads: OSM classes → HighwayClass, surface → paved | unpaved | unknown
INSERT INTO "RoadSegment" ("osmWayId", highway, surface, "surfaceRaw", name, "nameFa", ref, "maxspeedKmh",
                           oneway, toll, "motorcycleBanned", geom, "importedAt")
SELECT r.way_id,
       CASE regexp_replace(r.highway, '_link$', '')
         WHEN 'motorway' THEN 'motorway' WHEN 'trunk' THEN 'trunk' WHEN 'primary' THEN 'primary'
         WHEN 'secondary' THEN 'secondary' WHEN 'tertiary' THEN 'tertiary' WHEN 'unclassified' THEN 'unclassified'
         WHEN 'track' THEN 'track' ELSE 'residential' END,
       CASE
         WHEN r.surface IN ('paved','asphalt','concrete','concrete:plates','concrete:lanes','paving_stones','sett','chipseal','metal') THEN 'paved'
         WHEN r.surface IN ('unpaved','gravel','fine_gravel','dirt','earth','ground','sand','compacted','mud','grass','pebblestone','rock','salt','snow','ice') THEN 'unpaved'
         ELSE 'unknown' END,
       r.surface, r.name, r.name_fa, r.ref,
       CASE WHEN r.maxspeed ~ '^[0-9]{1,3}$' THEN r.maxspeed::int END,
       coalesce(r.oneway IN ('yes', '1', 'true', '-1'), false),
       CASE WHEN r.toll IN ('yes', 'no') THEN r.toll = 'yes' END,
       -- آزادراه: motorcycles are banned on every motorway in Iran (D-010)
       regexp_replace(r.highway, '_link$', '') = 'motorway' OR coalesce(r.motorcycle = 'no', false),
       r.geom, now()
FROM osm_import.roads r
ON CONFLICT ("osmWayId") DO UPDATE SET
  highway = EXCLUDED.highway, surface = EXCLUDED.surface, "surfaceRaw" = EXCLUDED."surfaceRaw", name = EXCLUDED.name,
  "nameFa" = EXCLUDED."nameFa", ref = EXCLUDED.ref, "maxspeedKmh" = EXCLUDED."maxspeedKmh", oneway = EXCLUDED.oneway,
  toll = EXCLUDED.toll, "motorcycleBanned" = EXCLUDED."motorcycleBanned", geom = EXCLUDED.geom,
  "importedAt" = EXCLUDED."importedAt";

-- the regions where route preferences and road surfaces can be answered
UPDATE "Province" SET "roadsImportedAt" = now()
WHERE key IN (SELECT lower(iso) FROM osm_import.provinces) AND EXISTS (SELECT 1 FROM osm_import.roads);

-- POIs → Place (source osm). Only refresh rows that are still pure OSM.
INSERT INTO "Place" (id, "categoryKey", name, "nameEn", point, address, phone, "openingHours", source, "osmId", "createdAt", "updatedAt")
SELECT gen_random_uuid(), p.category, p.name, p.name_en, p.geom, p.addr, left(p.phone, 30), left(p.opening_hours, 200), 'osm',
       CASE p.osm_type WHEN 'N' THEN 'node/' WHEN 'W' THEN 'way/' ELSE 'relation/' END || p.osm_id, now(), now()
FROM osm_import.pois p
JOIN "PlaceCategory" c ON c.key = p.category
ON CONFLICT ("osmId") DO UPDATE SET
  "categoryKey" = EXCLUDED."categoryKey", name = EXCLUDED.name, "nameEn" = EXCLUDED."nameEn", point = EXCLUDED.point,
  address = EXCLUDED.address, phone = EXCLUDED.phone, "openingHours" = EXCLUDED."openingHours", "updatedAt" = now()
WHERE "Place".source = 'osm';

-- fuel places need their FuelStation row; fuel types stay EMPTY (= unknown) until an admin verifies them (D-012)
INSERT INTO "FuelStation" ("placeId", "fuelTypes")
SELECT id, '{}' FROM "Place" WHERE "categoryKey" = 'fuel' AND source = 'osm'
ON CONFLICT ("placeId") DO NOTHING;

COMMIT;
