/**
 * The small map of the whole country for the web panel (D-058):
 *   pnpm --filter @ride/api basemap:build --build 20261225 [--maxzoom 7] [--basemap <url or path>]
 * Reads a few MB by range requests. Production should read from our own mirror (D-036).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { IRAN_BBOX as b } from '@ride/shared';
import { loadConfig } from '../src/config';
import { createPrisma } from '../src/db/client';
import { createProviders } from '../src/providers';
import { OVERVIEW_KEY, overviewFileKey } from '../src/web/overview';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}
const { values: a } = parseArgs({
  options: {
    build: { type: 'string' },
    basemap: { type: 'string' },
    maxzoom: { type: 'string', default: '7' },
  },
});
if (!a.build || !/^\d{8}$/.test(a.build)) {
  console.error('--build <YYYYMMDD> (Protomaps daily build id) is required');
  process.exit(1);
}
const config = loadConfig(process.env);
const prisma = createPrisma(config.DATABASE_URL);
const { storage } = createProviders(config, undefined, prisma);
const dir = mkdtempSync(join(tmpdir(), 'ride-overview-'));
try {
  const file = join(dir, 'overview.pmtiles');
  execFileSync(
    process.env.PMTILES_BIN ?? 'pmtiles',
    [
      'extract',
      a.basemap ?? `https://build.protomaps.com/${a.build}.pmtiles`,
      file,
      `--bbox=${b.minLon},${b.minLat},${b.maxLon},${b.maxLat}`,
      `--maxzoom=${a.maxzoom}`,
      '--quiet',
    ],
    { stdio: 'inherit' },
  );
  const version = `${a.build}-z${a.maxzoom}`;
  const { size: bytes } = statSync(file);
  await storage.putFile(overviewFileKey(version), file, 'application/vnd.pmtiles');
  await storage.put(
    OVERVIEW_KEY,
    Buffer.from(JSON.stringify({ version, bytes, maxZoom: Number(a.maxzoom) })),
    'application/json',
  );
  console.warn(`overview ${version}: ${bytes} bytes`);
} finally {
  rmSync(dir, { recursive: true });
  await prisma.$disconnect();
}
