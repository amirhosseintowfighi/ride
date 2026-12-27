/**
 * Integration tests against real PostGIS + Redis from infra/docker-compose.yml.
 * Run: pnpm infra:up && pnpm db:migrate && pnpm test:integration
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadConfig } from './config';
import { createDeps } from './deps';

const config = loadConfig({
  ...process.env,
  LOCAL_STORAGE_DIR: mkdtempSync(join(tmpdir(), 'ride-it-')),
});
const deps = createDeps(config, () => {});

afterAll(async () => deps.close());

describe('integration: database + redis', () => {
  it('/health/ready reports postgis and redis ok', async () => {
    const app = await buildApp({ ...deps, close: async () => {} });
    const res = await app.inject({ url: '/health/ready' });
    expect(res.json()).toMatchObject({
      status: 'ready',
      checks: { postgres: { ok: true }, redis: { ok: true } },
    });
    await app.close();
  });

  it('migration applied: PostGIS geometry column + CHECK constraints are enforced', async () => {
    const prisma = deps.prisma!;
    await prisma.placeCategory.upsert({
      where: { key: 'it-test' },
      update: {},
      create: { key: 'it-test', nameFa: 'آزمون', icon: 'flag' },
    });
    const id = '00000000-0000-4000-8000-000000000001';
    await prisma.$executeRaw`DELETE FROM "Place" WHERE id = ${id}::uuid`;
    await prisma.$executeRaw`
      INSERT INTO "Place" (id, "categoryKey", name, point, source, "updatedAt")
      VALUES (${id}::uuid, 'it-test', 'نقطه‌ی آزمون', ST_SetSRID(ST_MakePoint(51.389, 35.6892), 4326), 'mock', now())`;
    const rows = await prisma.$queryRaw<
      { lat: number }[]
    >`SELECT ST_Y(point) AS lat FROM "Place" WHERE id = ${id}::uuid`;
    expect(rows[0]!.lat).toBeCloseTo(35.6892, 4);

    // verified without a tested note must be rejected by the DB itself
    await expect(
      prisma.place.update({ where: { id }, data: { verified: true } }),
    ).rejects.toThrow();

    await prisma.$executeRaw`DELETE FROM "Place" WHERE id = ${id}::uuid`;
    await prisma.placeCategory.delete({ where: { key: 'it-test' } });
  });
});
