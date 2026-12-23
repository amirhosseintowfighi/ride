/**
 * Build (and optionally publish) offline packs for provinces imported by data/osm/import.sh.
 *   pnpm --filter @ride/api pack:build -- --region ir-01 --build 20261220 [--maxzoom 14] [--publish]
 *   pnpm --filter @ride/api pack:build -- --all --build 20261220 --publish
 * --build picks https://build.protomaps.com/<build>.pmtiles; --basemap overrides it with a local
 * path or our own mirror (production should read from our mirror, D-036). Needs go-pmtiles on PATH
 * (or PMTILES_BIN). See data/README.md.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig } from '../src/config';
import { createPrisma } from '../src/db/client';
import { buildPack } from '../src/packs/build';
import { createProviders } from '../src/providers';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}

const { values: a } = parseArgs({
  options: {
    region: { type: 'string', multiple: true },
    all: { type: 'boolean', default: false },
    build: { type: 'string' },
    basemap: { type: 'string' },
    maxzoom: { type: 'string', default: '14' },
    publish: { type: 'boolean', default: false },
    work: { type: 'string', default: join(tmpdir(), 'ride-packs') },
  },
});
if (!a.build || !/^\d{8}$/.test(a.build)) {
  console.error('--build <YYYYMMDD> (Protomaps daily build id) is required');
  process.exit(1);
}
const config = loadConfig(process.env);
const prisma = createPrisma(config.DATABASE_URL);
const { storage } = createProviders(config, undefined, prisma);
try {
  const regions = a.all
    ? (
        await prisma.province.findMany({
          where: { osmRelationId: { not: null } }, // real provinces; areas must be named explicitly
          select: { key: true },
          orderBy: { key: 'asc' },
        })
      ).map((p) => p.key)
    : (a.region ?? []);
  if (!regions.length) throw new Error('give --region <key> (repeatable) or --all');
  for (const regionKey of regions) {
    const r = await buildPack({
      prisma,
      storage,
      regionKey,
      basemap: a.basemap ?? `https://build.protomaps.com/${a.build}.pmtiles`,
      basemapBuild: a.build,
      maxZoom: Number(a.maxzoom),
      workDir: a.work,
      pmtilesBin: process.env.PMTILES_BIN,
      publish: a.publish,
      log: (m) => console.warn(`[${regionKey}] ${m}`),
    });
    console.warn(
      `[${regionKey}] ${a.publish ? 'published' : 'uploaded (unpublished)'} ${r.version}`,
    );
    for (const f of r.files)
      console.warn(`  ${f.sha256}  ${f.bytes.toString().padStart(11)}  ${f.name}`);
  }
} finally {
  await prisma.$disconnect();
}
