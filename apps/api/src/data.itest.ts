/**
 * OSM import pipeline (data/osm): osm2pgsql flex style + merge.sql on a SYNTHETIC fixture, in a
 * throwaway database so fixture rows never reach the dev DB. Needs osm2pgsql, ogr2ogr + psql on PATH
 * (CI installs them). Locally it is skipped without them unless REQUIRE_DATA_TOOLS=1.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { searchPack } from '@ride/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrisma, type PrismaClient } from './db/client';
import { buildPack } from './packs/build';
import { publishCatalog } from './packs/catalog';
import { openIndexDb } from './packs/indexDb';
import { PostgisOsmRoadAttributesProvider } from './providers/roadAttributes';
import { harness } from './test/harness';
import { tmpDir } from './test/helpers';

const pmtiles = process.env.PMTILES_BIN ?? 'pmtiles';
const haveTools =
  ['osm2pgsql', 'psql', 'ogr2ogr'].every((t) => spawnSync(t, ['--version']).status === 0) &&
  spawnSync(pmtiles, ['version']).status === 0;
const required = process.env.REQUIRE_DATA_TOOLS === '1' || !!process.env.CI;
const root = resolve(__dirname, '../../..');
const base = (process.env.DATABASE_URL ?? '').replace(/\?.*$/, '');
const dbName = `ride_osm_it_${randomBytes(4).toString('hex')}`;
const url = base.replace(/\/[^/]+$/, `/${dbName}`);
const admin = base.replace(/\/[^/]+$/, '/postgres');

const searchFile = async (path: string, q: string) => {
  const { run, close } = openIndexDb(path);
  try {
    return await searchPack(run, q);
  } finally {
    close();
  }
};

describe.skipIf(!haveTools && !required)('OSM import pipeline', () => {
  let prisma: PrismaClient;
  const runImport = () =>
    execFileSync(
      'bash',
      [resolve(root, 'data/osm/import.sh'), resolve(root, 'data/osm/test/fixture.osm')],
      {
        env: { ...process.env, DATABASE_URL: url },
        stdio: 'pipe',
      },
    ).toString();

  beforeAll(() => {
    expect(
      haveTools,
      'osm2pgsql, psql, ogr2ogr and pmtiles (or PMTILES_BIN) must be installed (REQUIRE_DATA_TOOLS/CI)',
    ).toBe(true);
    execFileSync('psql', [admin, '-q', '-c', `CREATE DATABASE ${dbName}`]);
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrisma(url);
    execFileSync('psql', [
      url,
      '-q',
      '-c',
      `INSERT INTO "PlaceCategory"(key,"nameFa",icon,"order") VALUES ('fuel','پمپ‌بنزین','fuel',1),('hospital','بیمارستان','hospital',2),('restaurant','رستوران','utensils',3)`,
    ]);
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    execFileSync('psql', [admin, '-q', '-c', `DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`]);
  });

  it(
    'imports provinces, settlements, roads and named POIs; re-running is idempotent',
    { timeout: 60_000 },
    async () => {
      expect(runImport()).toMatch(/provinces 1\s+settlements 1\s+roads 3\s+osm places 3/);
      expect(runImport()).toMatch(/provinces 1\s+settlements 1\s+roads 3\s+osm places 3/);

      expect(
        await prisma.province.findMany({ select: { key: true, nameFa: true, bbox: true } }),
      ).toEqual([{ key: 'ir-99', nameFa: 'استان آزمون', bbox: [50, 36, 50.2, 36.2] }]);
      expect(
        await prisma.settlement.findMany({
          select: { osmId: true, kind: true, population: true, provinceKey: true },
        }),
      ).toEqual([{ osmId: 'node/10', kind: 'village', population: 1200, provinceKey: 'ir-99' }]);

      const roads = await prisma.roadSegment.findMany({
        orderBy: { osmWayId: 'asc' },
        select: { osmWayId: true, highway: true, surface: true, motorcycleBanned: true },
      });
      expect(roads).toEqual([
        { osmWayId: 400n, highway: 'motorway', surface: 'unknown', motorcycleBanned: true }, // آزادراه
        { osmWayId: 401n, highway: 'track', surface: 'unpaved', motorcycleBanned: false },
        { osmWayId: 402n, highway: 'secondary', surface: 'paved', motorcycleBanned: true }, // motorcycle=no
      ]); // the footway is not imported

      // the province now counts as having road data, and the provider reads these roads
      const attributes = new PostgisOsmRoadAttributesProvider(prisma);
      expect(await attributes.regions()).toEqual([{ key: 'ir-99', nameFa: 'استان آزمون' }]);

      const places = await prisma.place.findMany({
        orderBy: { osmId: 'asc' },
        include: { fuelStation: true },
      });
      expect(places.map((p) => [p.osmId, p.categoryKey, p.name, p.source])).toEqual([
        ['node/20', 'fuel', 'جایگاه آزمون', 'osm'],
        ['node/22', 'hospital', 'بیمارستان آزمون', 'osm'], // name:fa preferred
        ['way/300', 'restaurant', 'رستوران آزمون', 'osm'], // building centroid
      ]); // the unnamed fuel node is skipped
      expect(places[0]!.fuelStation?.fuelTypes).toEqual([]); // unknown until an admin verifies (D-012)
    },
  );

  it('never overwrites a place an admin has edited', { timeout: 60_000 }, async () => {
    await prisma.place.update({
      where: { osmId: 'node/20' },
      data: { name: 'نام ویرایش‌شده', source: 'admin' },
    });
    runImport();
    expect((await prisma.place.findUniqueOrThrow({ where: { osmId: 'node/20' } })).name).toBe(
      'نام ویرایش‌شده',
    );
  });

  it(
    'builds a province pack with exact sizes and checksums, served resumably',
    { timeout: 60_000 },
    async () => {
      const h = await harness({ DATABASE_URL: url, TILE_PROVIDER: 'pmtiles' });
      const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
      const build = (publish: boolean) =>
        buildPack({
          prisma: h.deps.prisma,
          storage: h.deps.providers.storage,
          regionKey: 'ir-99',
          // a real 4-tile Protomaps cut (z9–10) of the fixture square, see data/osm/test/README.md
          basemap: resolve(root, 'data/osm/test/basemap-fixture.pmtiles'),
          basemapBuild: '20261220',
          maxZoom: 10,
          workDir: tmpDir(),
          pmtilesBin: pmtiles,
          publish,
        });
      try {
        const built = await build(true);
        expect(built).toMatchObject({ places: 3, settlements: 1 });

        const { packs } = (await h.app.inject({ url: '/packs' })).json();
        expect(packs).toHaveLength(1);
        const [pack] = packs;
        expect(pack).toMatchObject({
          regionKey: 'ir-99',
          nameFa: 'استان آزمون',
          version: built.version,
          sha256: built.sha256,
          bytes: built.bytes,
          minZoom: 0,
          maxZoom: 10,
          basemapBuild: '20261220',
          coverage: { kind: 'province' },
        });
        expect(pack.attribution).toMatch(/OpenStreetMap contributors, ODbL/);

        const files: Record<string, Buffer> = {};
        for (const f of pack.files) {
          const r = await h.app.inject({ url: f.url });
          expect(r.statusCode).toBe(200);
          expect(r.headers.etag).toBe(`"${f.sha256}"`);
          expect(r.headers['accept-ranges']).toBe('bytes');
          expect(r.rawPayload.length).toBe(f.bytes); // exact, not estimated
          expect(sha(r.rawPayload)).toBe(f.sha256);
          files[f.name] = r.rawPayload;
        }
        expect(files['tiles.pmtiles']!.subarray(0, 7).toString()).toBe('PMTiles');
        expect(files['tiles.pmtiles']![7]).toBe(3); // spec v3

        const idx = join(tmpDir(), 'index.sqlite');
        writeFileSync(idx, files['index.sqlite']!);
        expect((await searchFile(idx, 'آزمون')).map((x) => x.kind).sort()).toEqual([
          'place',
          'place',
          'settlement',
        ]);

        // resumable: first bytes, then the rest with If-Range, reassembles to the same sha256
        const tiles = pack.files.find((f: { name: string }) => f.name === 'tiles.pmtiles');
        const head = await h.app.inject({ url: tiles.url, headers: { range: 'bytes=0-99' } });
        expect(head.statusCode).toBe(206);
        expect(head.headers['content-range']).toBe(`bytes 0-99/${tiles.bytes}`);
        const rest = await h.app.inject({
          url: tiles.url,
          headers: { range: 'bytes=100-', 'if-range': `"${tiles.sha256}"` },
        });
        expect(rest.statusCode).toBe(206);
        expect(sha(Buffer.concat([head.rawPayload, rest.rawPayload]))).toBe(tiles.sha256);
        // stale partial file (different validator) → whole file; unsatisfiable → 416
        expect(
          (
            await h.app.inject({
              url: tiles.url,
              headers: { range: 'bytes=100-', 'if-range': '"x"' },
            })
          ).statusCode,
        ).toBe(200);
        const bad = await h.app.inject({
          url: tiles.url,
          headers: { range: `bytes=${tiles.bytes}-` },
        });
        expect(bad.statusCode).toBe(416);
        expect(bad.headers['content-range']).toBe(`bytes */${tiles.bytes}`);
        const hd = await h.app.inject({ method: 'HEAD', url: tiles.url });
        expect([hd.statusCode, hd.headers['content-length']]).toEqual([200, String(tiles.bytes)]);

        // a rebuild that is not published hides the pack; the old version's URLs are gone (410)
        const unpublished = await build(false);
        expect((await h.app.inject({ url: '/packs' })).json().packs).toEqual([]);
        expect(unpublished.sha256).toMatch(/^[a-f0-9]{64}$/);
        await h.deps.prisma.offlinePack.update({
          where: { regionKey: 'ir-99' },
          data: { published: true },
        });
        await publishCatalog(h.deps.prisma, h.deps.providers.storage);
        expect(unpublished.version).not.toBe(built.version); // built_at differs, so the content does
        expect((await h.app.inject({ url: tiles.url })).statusCode).toBe(410);
        expect((await h.app.inject({ url: '/packs/ir-99/x/tiles.pmtiles' })).statusCode).toBe(410);
        expect((await h.app.inject({ url: '/packs/ir-00/x/tiles.pmtiles' })).statusCode).toBe(404);
      } finally {
        await h.close();
      }
    },
  );

  it(
    'builds an approximate-area pack from basemap tiles alone (no .osm.pbf), idempotently',
    { timeout: 60_000 },
    async () => {
      const basemap = resolve(root, 'data/osm/test/basemap-fixture.pmtiles');
      const importArea = (key: string) =>
        execFileSync(
          'bash',
          [
            resolve(root, 'data/osm/import-area.sh'),
            basemap,
            key,
            'محدوده‌ی آزمون',
            '49.9,36.0,50.2,36.3',
          ],
          { env: { ...process.env, DATABASE_URL: url, ZOOM: '10' }, stdio: 'pipe' },
        ).toString();
      const n = (out: string) => Number(/settlements in area (\d+)/.exec(out)?.[1]);
      const first = n(importArea('test-area'));
      expect(first).toBeGreaterThan(5);
      expect(n(importArea('test-area'))).toBe(first);
      expect(() => importArea('ir-01')).toThrow(); // ISO keys are for real boundaries only

      const area = await prisma.province.findUniqueOrThrow({ where: { key: 'test-area' } });
      expect(area).toMatchObject({ osmRelationId: null, bbox: [49.9, 36, 50.2, 36.3] });
      const byName = async (name: string) =>
        prisma.settlement.findFirstOrThrow({ where: { name } });
      expect(await byName('بیدستان')).toMatchObject({
        osmId: 'node/820252454', // tile feature id minus the (1 << 44) node marker
        kind: 'town',
        nameEn: 'Bidestan',
        population: 18060,
        provinceKey: null, // a bbox says nothing about the province
      });
      // Protomaps writes 2000 for a village with no population tag: unknown stays unknown
      expect((await byName('لیا')).population).toBeNull();
      // the full import's row is not downgraded by tile data
      expect(await prisma.settlement.findUnique({ where: { osmId: 'node/10' } })).toMatchObject({
        provinceKey: 'ir-99',
      });

      const h = await harness({ DATABASE_URL: url, TILE_PROVIDER: 'pmtiles' });
      try {
        const workDir = tmpDir();
        const built = await buildPack({
          prisma: h.deps.prisma,
          storage: h.deps.providers.storage,
          regionKey: 'test-area',
          basemap,
          basemapBuild: '20261220',
          maxZoom: 10,
          workDir,
          pmtilesBin: pmtiles,
          publish: true,
        });
        expect(built.settlements).toBeGreaterThanOrEqual(first);
        const idx = join(workDir, 'test-area', 'index.sqlite');
        const qazvin = await byName('قزوین');
        // typed with an Arabic yeh; the city itself comes first
        expect((await searchFile(idx, 'قزوين'))[0]?.id).toBe(qazvin.osmId);
        const { packs } = (await h.app.inject({ url: '/packs' })).json();
        const pack = packs.find((p: { regionKey: string }) => p.regionKey === 'test-area');
        // roads are not in the basemap: route preferences don't work in a rectangle (D-040)
        expect(
          await prisma.province.findUniqueOrThrow({
            where: { key: 'test-area' },
            select: { roadsImportedAt: true },
          }),
        ).toEqual({ roadsImportedAt: null });
        // a rectangle must say so, whatever it is called
        expect(pack.coverage.kind).toBe('area');
        expect(pack.coverage.noteFa).toContain('نه مرز استان');
        // data time comes from the basemap itself
        expect(new Date(pack.osmDataAt).toISOString()).toBe('2026-12-20T04:00:00.000Z');
      } finally {
        await h.close();
      }
    },
  );
});
