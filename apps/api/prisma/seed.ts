/**
 * Seed script — idempotent (upserts). Run: pnpm db:seed
 * Motorcycle models are marked source = "seed" (PLAN §1.3); places are real OSM rows marked
 * source = "osm" (see src/seed/places.ts for provenance).
 */
import { createMotorcycleModelBodySchema } from '@ride/shared';
import { createPrisma } from '../src/db/client';
import { MOTORCYCLE_SEED } from '../src/seed/motorcycles';
import { seedOsmPlaces } from '../src/seed/seedPlaces';
import { seedRoutes } from '../src/seed/seedRoutes';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}

const prisma = createPrisma(process.env.DATABASE_URL ?? '');

const PLACE_CATEGORIES = [
  { key: 'attraction', nameFa: 'جاذبه‌ی گردشگری', icon: 'landmark', order: 1 },
  { key: 'fuel', nameFa: 'پمپ‌بنزین', icon: 'fuel', order: 2 },
  { key: 'repair', nameFa: 'تعمیرگاه', icon: 'wrench', order: 3 },
  { key: 'rest', nameFa: 'استراحتگاه', icon: 'coffee', order: 4 },
  { key: 'restaurant', nameFa: 'رستوران', icon: 'utensils', order: 5 },
  { key: 'hotel', nameFa: 'اقامتگاه', icon: 'bed', order: 6 },
  { key: 'hospital', nameFa: 'بیمارستان', icon: 'hospital', order: 7 },
  { key: 'camp', nameFa: 'کمپ', icon: 'tent', order: 8 },
];

async function main() {
  for (const { seedKey: _k, ...raw } of MOTORCYCLE_SEED) {
    const m = createMotorcycleModelBodySchema.parse(raw);
    await prisma.motorcycleModel.upsert({
      where: { make_model_yearFrom: { make: m.make, model: m.model, yearFrom: m.yearFrom } },
      update: { ...m, source: 'seed' },
      create: { ...m, source: 'seed' },
    });
  }
  for (const c of PLACE_CATEGORIES) {
    await prisma.placeCategory.upsert({ where: { key: c.key }, update: c, create: c });
  }
  const places = await seedOsmPlaces(prisma);
  const routes = await seedRoutes(prisma);
  console.warn(
    `seeded ${MOTORCYCLE_SEED.length} motorcycle models, ${PLACE_CATEGORIES.length} place categories, ${places} OSM places, ${routes} routes`,
  );
}

await main().finally(() => prisma.$disconnect());
