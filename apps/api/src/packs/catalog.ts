import {
  packCatalogSchema,
  type OfflinePack,
  type PackCatalog,
  type PackCoverage,
} from '@ride/shared';
import type { PrismaClient } from '../db/client';
import type { StorageProvider } from '../providers/storage';

/** Published catalogue as one static object in storage, so a CDN can serve it next to the files. */
export const PACK_CATALOG_KEY = 'packs/catalog.json';

export const packFileKey = (regionKey: string, version: string, name: string) =>
  `packs/${regionKey}/${version}/${name}`;
export const packFileUrl = (regionKey: string, version: string, name: string) =>
  `/packs/${regionKey}/${version}/${name}`;

export const PACK_ATTRIBUTION =
  'Map data © OpenStreetMap contributors, ODbL (openstreetmap.org/copyright). Basemap tiles: Protomaps (protomaps.com).';

/** Generated from the stored kind, so a rectangle can't be published without saying what it is. */
export const PACK_COVERAGE: Record<PackCoverage['kind'], PackCoverage> = {
  province: {
    kind: 'province',
    noteFa: 'تا مرز رسمی استان در OpenStreetMap.',
    sourceFa: 'شهرها، روستاها و مکان‌ها از OpenStreetMap.',
  },
  area: {
    kind: 'area',
    noteFa:
      'این نقشه یک محدوده‌ی مستطیلی است، نه مرز استان. بخش‌هایی از استان‌های همسایه را هم دارد و ممکن است همه‌ی استان را نپوشاند.',
    sourceFa:
      'شهرها و روستاها از OpenStreetMap. مکان‌ها فقط یک فهرست اولیه است و همه‌ی پمپ‌بنزین‌ها و بیمارستان‌ها را ندارد.',
  },
};

export async function catalogFromDb(prisma: PrismaClient): Promise<PackCatalog> {
  const rows = await prisma.offlinePack.findMany({
    where: { published: true },
    include: { files: { orderBy: { name: 'asc' } } },
    orderBy: { regionKey: 'asc' },
  });
  const packs: OfflinePack[] = rows.map((p) => ({
    regionKey: p.regionKey,
    nameFa: p.nameFa,
    coverage: PACK_COVERAGE[p.coverage],
    bbox: p.bbox as [number, number, number, number],
    version: p.version,
    bytes: Number(p.bytes),
    sha256: p.sha256,
    minZoom: p.minZoom,
    maxZoom: p.maxZoom,
    basemapBuild: p.basemapBuild,
    osmDataAt: p.osmDataAt?.toISOString() ?? null,
    builtAt: p.builtAt.toISOString(),
    attribution: PACK_ATTRIBUTION,
    files: p.files.map((f) => ({
      name: f.name as OfflinePack['files'][number]['name'],
      bytes: Number(f.bytes),
      sha256: f.sha256,
      url: packFileUrl(p.regionKey, p.version, f.name),
    })),
  }));
  return packCatalogSchema.parse({ generatedAt: new Date().toISOString(), packs });
}

export async function publishCatalog(
  prisma: PrismaClient,
  storage: StorageProvider,
): Promise<PackCatalog> {
  const catalog = await catalogFromDb(prisma);
  await storage.put(PACK_CATALOG_KEY, Buffer.from(JSON.stringify(catalog)), 'application/json');
  return catalog;
}
