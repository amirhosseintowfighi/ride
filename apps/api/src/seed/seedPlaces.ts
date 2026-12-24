import { createHash } from 'node:crypto';
import type { PrismaClient } from '../db/client';
import { OSM_PLACE_SEED } from './places';

/**
 * The same id on every server (a version 5 UUID of the OSM id), so an offline pack built on one
 * server names places another one knows: riders rate places from the pack.
 */
export function placeIdFor(osmId: string): string {
  const h = createHash('sha1').update(`rekab:osm:${osmId}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  return h.toString('hex', 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/**
 * Upsert the OSM place seed by osmId. Same rule as data/osm/merge.sql: a row an admin has edited
 * (source ≠ 'osm') is never overwritten. Fuel stations get an empty fuel-type list (unknown).
 * Returns the number of seed rows now present.
 */
export async function seedOsmPlaces(prisma: PrismaClient): Promise<number> {
  for (const p of OSM_PLACE_SEED) {
    await prisma.$executeRaw`
      INSERT INTO "Place" (id, "categoryKey", name, "nameEn", point, source, "osmId", "createdAt", "updatedAt")
      VALUES (${placeIdFor(p.osmId)}::uuid, ${p.categoryKey}, ${p.name}, ${p.nameEn},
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
