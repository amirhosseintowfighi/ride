import type { PrismaClient } from '../db/client';
import { OSM_PLACE_SEED } from './places';

/**
 * Upsert the OSM place seed by osmId. Same rule as data/osm/merge.sql: a row an admin has edited
 * (source ≠ 'osm') is never overwritten. Fuel stations get an empty fuel-type list (unknown).
 * Returns the number of seed rows now present.
 */
export async function seedOsmPlaces(prisma: PrismaClient): Promise<number> {
  for (const p of OSM_PLACE_SEED) {
    await prisma.$executeRaw`
      INSERT INTO "Place" (id, "categoryKey", name, "nameEn", point, source, "osmId", "createdAt", "updatedAt")
      VALUES (gen_random_uuid(), ${p.categoryKey}, ${p.name}, ${p.nameEn},
              ST_SetSRID(ST_MakePoint(${p.lon}, ${p.lat}), 4326), 'osm', ${p.osmId}, now(), now())
      ON CONFLICT ("osmId") DO UPDATE SET
        "categoryKey" = EXCLUDED."categoryKey", name = EXCLUDED.name, "nameEn" = EXCLUDED."nameEn",
        point = EXCLUDED.point, "updatedAt" = now()
      WHERE "Place".source = 'osm'`;
  }
  const ids = OSM_PLACE_SEED.map((p) => p.osmId);
  await prisma.$executeRaw`
    INSERT INTO "FuelStation" ("placeId", "fuelTypes")
    SELECT id, '{}' FROM "Place" WHERE "categoryKey" = 'fuel' AND "osmId" = ANY(${ids})
    ON CONFLICT ("placeId") DO NOTHING`;
  return prisma.place.count({ where: { osmId: { in: ids } } });
}
