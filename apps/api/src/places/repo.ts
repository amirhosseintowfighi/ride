import type {
  AdminPlace,
  AdminPlacePhoto,
  CreatePlaceBody,
  Place,
  UpdatePlaceBody,
} from '@ride/shared';
import { liveSponsors } from '../ads/repo';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { ratings } from '../reviews/repo';

type Db = PrismaClient | Prisma.TransactionClient;

const include = { photos: { orderBy: { createdAt: 'asc' } }, fuelStation: true } as const;
type Row = Prisma.PlaceGetPayload<{ include: typeof include }>;
type PhotoRow = Row['photos'][number];

export interface LatLonRow {
  id: string;
  lat: number;
  lon: number;
}

/** PostGIS point read: Prisma can't select Unsupported columns. */
async function coords(db: Db, ids: string[]): Promise<Map<string, { lat: number; lon: number }>> {
  if (ids.length === 0) return new Map();
  const rows = await db.$queryRaw<LatLonRow[]>`
    SELECT id::text AS id, ST_Y(point) AS lat, ST_X(point) AS lon
    FROM "Place" WHERE id = ANY(${ids}::uuid[])`;
  return new Map(rows.map((r) => [r.id, { lat: Number(r.lat), lon: Number(r.lon) }]));
}

export async function setPoint(db: Db, id: string, lat: number, lon: number): Promise<void> {
  await db.$executeRaw`UPDATE "Place" SET point = ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326) WHERE id = ${id}::uuid`;
}

/** URLs are API paths; the apps prefix their API base. Keys are unguessable UUID paths. */
export const photoUrl = (id: string, size: 'thumb' | 'medium') => `/media/photos/${id}/${size}`;
export const adminPhotoUrl = (id: string, size: 'original' | 'thumb' | 'medium') =>
  `/admin/photos/${id}/file/${size}`;

function publicPhoto(p: PhotoRow) {
  return {
    id: p.id,
    caption: p.caption,
    thumbUrl: p.thumbKey ? photoUrl(p.id, 'thumb') : null,
    mediumUrl: p.mediumKey ? photoUrl(p.id, 'medium') : null,
    width: p.width,
    height: p.height,
  };
}

export function adminPhoto(p: PhotoRow): AdminPlacePhoto {
  return {
    ...publicPhoto(p),
    thumbUrl: p.thumbKey ? adminPhotoUrl(p.id, 'thumb') : null,
    mediumUrl: p.mediumKey ? adminPhotoUrl(p.id, 'medium') : null,
    originalUrl: adminPhotoUrl(p.id, 'original'),
    moderation: p.moderation,
    rejectReason: p.rejectReason,
    createdAt: p.createdAt.toISOString(),
  };
}

function base(r: Row, c: { lat: number; lon: number }) {
  return {
    id: r.id,
    categoryKey: r.categoryKey,
    name: r.name,
    nameEn: r.nameEn,
    lat: c.lat,
    lon: c.lon,
    address: r.address,
    phone: r.phone,
    openingHours: r.openingHours,
    priceRange: r.priceRange,
    verified: r.verified,
    source: r.source,
    osmId: r.osmId,
    fuelTypes: r.fuelStation?.fuelTypes ?? [],
    updatedAt: r.updatedAt.toISOString(),
  };
}

async function load(db: Db, where: Prisma.PlaceWhereInput, ids?: string[]) {
  const rows = await db.place.findMany({ where, include });
  const order = ids ? new Map(ids.map((id, i) => [id, i])) : null;
  if (order) rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  const c = await coords(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ r, c: c.get(r.id) ?? { lat: 0, lon: 0 } }));
}

/** Rider view: approved photos only; the tested note is NEVER included. */
export async function publicPlaces(db: Db, ids: string[]): Promise<Place[]> {
  const [rated, sponsored] = await Promise.all([ratings(db, 'places', ids), liveSponsors(db, ids)]);
  const marks = new Map(sponsored.map(({ placeId, ...mark }) => [placeId, mark]));
  return (await load(db, { id: { in: ids } }, ids)).map(({ r, c }) => ({
    ...base(r, c),
    photos: r.photos.filter((p) => p.moderation === 'approved').map(publicPhoto),
    rating: rated.get(r.id) ?? null,
    sponsored: marks.get(r.id) ?? null,
  }));
}

export async function adminPlace(db: Db, id: string): Promise<AdminPlace | null> {
  const [x] = await load(db, { id });
  return x
    ? {
        ...base(x.r, x.c),
        testedNote: x.r.testedNote,
        photos: x.r.photos.map(adminPhoto),
        createdAt: x.r.createdAt.toISOString(),
      }
    : null;
}

export async function adminPlaces(db: Db, ids: string[]): Promise<AdminPlace[]> {
  return (await load(db, { id: { in: ids } }, ids)).map(({ r, c }) => ({
    ...base(r, c),
    testedNote: r.testedNote,
    photos: r.photos.map(adminPhoto),
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Sponsors are not in the order: what is paid for is the marker, not the rank (D-056). */
export async function idsInBbox(
  db: Db,
  bbox: [number, number, number, number],
  categories: string[] | null,
  limit: number,
): Promise<string[]> {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const rows = categories
    ? await db.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM "Place"
        WHERE point && ST_MakeEnvelope(${minLon}, ${minLat}, ${maxLon}, ${maxLat}, 4326)
          AND "categoryKey" = ANY(${categories}::text[])
        ORDER BY verified DESC, name LIMIT ${limit}`
    : await db.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM "Place"
        WHERE point && ST_MakeEnvelope(${minLon}, ${minLat}, ${maxLon}, ${maxLat}, 4326)
        ORDER BY verified DESC, name LIMIT ${limit}`;
  return rows.map((r) => r.id);
}

/** Place columns from a create body (point and fuel types are written separately). */
export function createFields(b: CreatePlaceBody) {
  const { lat: _lat, lon: _lon, fuelTypes: _f, ...rest } = b;
  return rest;
}

/** Place columns from a patch body. */
export function updateFields(b: UpdatePlaceBody) {
  const { lat: _lat, lon: _lon, fuelTypes: _f, ...rest } = b;
  return rest;
}

/** Fuel types live in FuelStation; only fuel places have the row. */
export async function setFuelTypes(
  db: Db,
  placeId: string,
  categoryKey: string,
  fuelTypes: CreatePlaceBody['fuelTypes'] | undefined,
) {
  if (categoryKey !== 'fuel') {
    await db.fuelStation.deleteMany({ where: { placeId } });
    return;
  }
  if (fuelTypes === undefined) return;
  await db.fuelStation.upsert({
    where: { placeId },
    create: { placeId, fuelTypes, fuelTypesVerifiedAt: fuelTypes.length ? new Date() : null },
    update: { fuelTypes, fuelTypesVerifiedAt: fuelTypes.length ? new Date() : null },
  });
}
