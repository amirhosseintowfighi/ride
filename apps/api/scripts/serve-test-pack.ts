/**
 * Serves one small pack over the same URLs as the API (`/packs`, Range downloads), with no database.
 * Only for the Android emulator job: tsx scripts/serve-test-pack.ts [port]
 * Map: the 4-tile fixture. Index: three real settlements from it (© OpenStreetMap contributors, ODbL).
 */
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { OfflinePack } from '@ride/shared';
import { PACK_ATTRIBUTION } from '../src/packs/catalog';
import { writeIndexDb } from '../src/packs/indexDb';
import { fileDigest, packDigest } from '../src/packs/manifest';
import { parseRange } from '../src/routes/packs';

const port = Number(process.argv[2] ?? 4000);
const town = (osmId: string, kind: string, name: string, lat: number, lon: number) => ({
  osmId,
  kind,
  name,
  nameFa: null,
  nameEn: null,
  population: null,
  lat,
  lon,
});

const main = async () => {
  const index = join(await mkdtemp(join(tmpdir(), 'test-pack-')), 'index.sqlite');
  const builtAt = new Date();
  await writeIndexDb(index, {
    regionKey: 'emulator-test',
    builtAt,
    osmDataAt: null,
    attribution: PACK_ATTRIBUTION,
    categories: [],
    places: [],
    settlements: [
      town('node/26082288', 'city', 'قزوین', 36.27, 50.0),
      town('node/820252454', 'town', 'بیدستان', 36.23, 50.123),
      town('node/3312647367', 'village', 'لیا', 36.087, 50.03),
    ],
  });
  const paths = {
    'tiles.pmtiles': resolve(import.meta.dirname, '../../../data/osm/test/basemap-fixture.pmtiles'),
    'index.sqlite': index,
  };
  const names = ['tiles.pmtiles', 'index.sqlite'] as const;
  const version = `test-${builtAt.getTime()}`;
  const files = await Promise.all(
    names.map(async (name) => ({
      name,
      ...(await fileDigest(paths[name])),
      url: `/packs/emulator-test/${version}/${name}`,
    })),
  );
  const pack: OfflinePack = {
    regionKey: 'emulator-test',
    nameFa: 'نقشه‌ی آزمون',
    bbox: [49.9, 36.0, 50.2, 36.3],
    version,
    bytes: files.reduce((n, f) => n + f.bytes, 0),
    sha256: packDigest(files),
    minZoom: 0,
    maxZoom: 10,
    basemapBuild: '20261220',
    osmDataAt: null,
    builtAt: builtAt.toISOString(),
    attribution: PACK_ATTRIBUTION,
    files,
  };
  const body = Object.fromEntries(
    await Promise.all(files.map(async (f) => [f.url, await readFile(paths[f.name])] as const)),
  );
  createServer((req, res) => {
    const file = body[req.url ?? ''];
    if (!file) {
      const known = req.url === '/packs';
      res.writeHead(known ? 200 : 404, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(known ? { packs: [pack] } : { error: 'not_found' }));
    }
    const range = parseRange(req.headers.range, file.length);
    if (range === 'bad') return res.writeHead(416).end();
    if (!range) return res.writeHead(200).end(file);
    const part = file.subarray(range.start, range.end + 1);
    res.writeHead(206, {
      'content-range': `bytes ${range.start}-${range.end}/${file.length}`,
      'content-length': part.length,
    });
    res.end(part);
  }).listen(port, '127.0.0.1', () => console.warn(`test pack on http://127.0.0.1:${port}/packs`));
};
void main();
