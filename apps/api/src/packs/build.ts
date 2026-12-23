import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PACK_FILE_NAMES } from '@ride/shared';
import type { PrismaClient } from '../db/client';
import type { StorageProvider } from '../providers/storage';
import { PACK_ATTRIBUTION, packFileKey, publishCatalog } from './catalog';
import { writeIndexDb, type IndexPlace, type IndexSettlement } from './indexDb';
import { fileDigest, packDigest } from './manifest';

const run = promisify(execFile);

export interface BuildPackOptions {
  prisma: PrismaClient;
  storage: StorageProvider;
  regionKey: string;
  /** local path or https URL of a Protomaps basemap .pmtiles (e.g. build.protomaps.com/<date>.pmtiles) */
  basemap: string;
  /** Protomaps build id the basemap came from, recorded in the catalogue, e.g. "20261220" */
  basemapBuild: string | null;
  maxZoom: number;
  workDir: string;
  /** go-pmtiles binary (github.com/protomaps/go-pmtiles) */
  pmtilesBin?: string;
  /** make it visible in the catalogue (otherwise built + uploaded but unpublished, for checking) */
  publish: boolean;
  now?: Date;
  log?: (msg: string) => void;
}

export interface BuiltPack {
  regionKey: string;
  version: string;
  sha256: string;
  bytes: number;
  files: { name: string; bytes: number; sha256: string }[];
  places: number;
  settlements: number;
}

export async function buildPack(o: BuildPackOptions): Promise<BuiltPack> {
  const log = o.log ?? (() => {});
  const now = o.now ?? new Date();
  const { prisma } = o;
  if (!/^[a-z0-9-]+$/.test(o.regionKey)) throw new Error(`bad region key ${o.regionKey}`);
  if (o.maxZoom < 0 || o.maxZoom > 15) throw new Error('maxZoom must be 0–15');

  const [province] = await prisma.$queryRaw<
    { key: string; nameFa: string; bbox: number[]; geojson: string | null; official: boolean }[]
  >`SELECT key, "nameFa", bbox, "osmRelationId" IS NOT NULL AS official, ST_AsGeoJSON(geom) AS geojson FROM "Province" WHERE key = ${o.regionKey}`;
  if (!province)
    throw new Error(
      `region ${o.regionKey} not found — run data/osm/import.sh or import-area.sh first`,
    );
  if (!province.geojson) throw new Error(`province ${o.regionKey} has no boundary geometry`);

  const dir = join(o.workDir, o.regionKey);
  await mkdir(dir, { recursive: true });
  const regionFile = join(dir, 'region.geojson');
  await writeFile(regionFile, province.geojson);

  // 1. tiles: cut the province out of the planet basemap (range requests; never the whole planet)
  const tiles = join(dir, 'tiles.pmtiles');
  log(`extracting tiles z0–${o.maxZoom} from ${o.basemap}`);
  await run(
    o.pmtilesBin ?? 'pmtiles',
    ['extract', o.basemap, tiles, `--region=${regionFile}`, `--maxzoom=${o.maxZoom}`, '--quiet'],
    { maxBuffer: 16 * 1024 * 1024 },
  );

  // 2. index: places and settlements inside the boundary (by geometry, so areas work too)
  const places = await prisma.$queryRaw<IndexPlace[]>`
    SELECT p.id, p."categoryKey", p.name, p."nameEn", ST_Y(p.point) AS lat, ST_X(p.point) AS lon,
           p.phone, p."openingHours", p.premium, p.verified,
           COALESCE(f."fuelTypes"::text[], '{}') AS "fuelTypes"
    FROM "Place" p LEFT JOIN "FuelStation" f ON f."placeId" = p.id
    WHERE p.point IS NOT NULL
      AND ST_Intersects(p.point, (SELECT geom FROM "Province" WHERE key = ${o.regionKey}))
    ORDER BY p.id`;
  const settlements = await prisma.$queryRaw<IndexSettlement[]>`
    SELECT "osmId", kind::text, name, "nameFa", "nameEn", population,
           ST_Y(point) AS lat, ST_X(point) AS lon
    FROM "Settlement"
    WHERE point IS NOT NULL
      AND ST_Intersects(point, (SELECT geom FROM "Province" WHERE key = ${o.regionKey}))
    ORDER BY "osmId"`;
  const categories = await prisma.placeCategory.findMany({
    select: { key: true, nameFa: true, icon: true, order: true },
    orderBy: { order: 'asc' },
  });
  const osmDataAt = await importedDataAt(prisma);
  const index = join(dir, 'index.sqlite');
  await writeIndexDb(index, {
    regionKey: o.regionKey,
    builtAt: now,
    osmDataAt,
    attribution: PACK_ATTRIBUTION,
    categories,
    places,
    settlements,
  });
  log(`index: ${places.length} places, ${settlements.length} settlements`);

  // 3. exact sizes and checksums, then a content-addressed version
  const paths: Record<(typeof PACK_FILE_NAMES)[number], string> = {
    'tiles.pmtiles': tiles,
    'index.sqlite': index,
  };
  const files = await Promise.all(
    PACK_FILE_NAMES.map(async (name) => ({ name, ...(await fileDigest(paths[name])) })),
  );
  const sha256 = packDigest(files);
  const version = `${now.toISOString().slice(0, 10).replaceAll('-', '')}-${sha256.slice(0, 8)}`;
  const bytes = files.reduce((n, f) => n + f.bytes, 0);

  // 4. upload (immutable, versioned keys), then switch the catalogue row in one transaction
  for (const f of files) {
    await o.storage.putFile(
      packFileKey(o.regionKey, version, f.name),
      paths[f.name],
      f.name.endsWith('.sqlite') ? 'application/vnd.sqlite3' : 'application/vnd.pmtiles',
    );
  }
  const pack = {
    nameFa: province.nameFa,
    coverage: province.official ? ('province' as const) : ('area' as const),
    bbox: province.bbox,
    version,
    bytes: BigInt(bytes),
    sha256,
    storageKey: `packs/${o.regionKey}/${version}/`,
    minZoom: 0,
    maxZoom: o.maxZoom,
    basemapBuild: o.basemapBuild,
    osmDataAt,
    published: o.publish,
    builtAt: now,
  };
  await prisma.$transaction([
    prisma.offlinePackFile.deleteMany({ where: { regionKey: o.regionKey } }),
    prisma.offlinePack.upsert({
      where: { regionKey: o.regionKey },
      create: { regionKey: o.regionKey, ...pack },
      update: pack,
    }),
    prisma.offlinePackFile.createMany({
      data: files.map((f) => ({
        regionKey: o.regionKey,
        name: f.name,
        storageKey: packFileKey(o.regionKey, version, f.name),
        bytes: BigInt(f.bytes),
        sha256: f.sha256,
      })),
    }),
  ]);
  await publishCatalog(prisma, o.storage);
  log(`pack ${o.regionKey} ${version}: ${bytes} bytes, sha256 ${sha256}`);
  return {
    regionKey: o.regionKey,
    version,
    sha256,
    bytes,
    files,
    places: places.length,
    settlements: settlements.length,
  };
}

/** Timestamp of the imported OSM extract, written by data/osm/import.sh (null if unknown). */
async function importedDataAt(prisma: PrismaClient): Promise<Date | null> {
  const [t] = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT to_regclass('osm_import.import_meta') IS NOT NULL AS exists`;
  if (!t?.exists) return null;
  const [row] = await prisma.$queryRaw<{ data_at: Date | null }[]>`
    SELECT data_at FROM osm_import.import_meta ORDER BY imported_at DESC LIMIT 1`;
  return row?.data_at ?? null;
}
