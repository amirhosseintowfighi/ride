import type {
  AdminRoute,
  AdminRouteSummary,
  CuratedRoute,
  CuratedRouteSummary,
} from '@ride/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { ratings } from '../reviews/repo';
import type { RouteFacts } from './evaluate';

type Db = PrismaClient | Prisma.TransactionClient;
type Line = [number, number][];

const photos = {
  orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
} satisfies Prisma.Route$photosArgs;
type Row = Prisma.RouteGetPayload<{ include: { photos: true } }>;

export const routePhotoUrl = (id: string, size: 'thumb' | 'medium') =>
  `/media/route-photos/${id}/${size}`;

function summary(r: Row, rating: CuratedRouteSummary['rating']): CuratedRouteSummary {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    summary: r.summary,
    tags: r.tags as CuratedRouteSummary['tags'],
    seasons: r.seasons as CuratedRouteSummary['seasons'],
    premium: r.premium,
    source: r.source,
    distanceM: r.distanceM,
    elevGainM: r.elevGainM,
    maxAltitudeM: r.maxAltitudeM,
    difficultyAuto: r.difficultyAuto,
    difficultyOverride: r.difficultyOverride,
    rating,
    coverUrl: r.photos[0] ? routePhotoUrl(r.photos[0].id, 'thumb') : null,
  };
}

export async function routeSummaries(
  db: Db,
  where: Prisma.RouteWhereInput,
): Promise<AdminRouteSummary[]> {
  const rows = await db.route.findMany({
    where,
    include: { photos },
    orderBy: [{ title: 'asc' }, { id: 'asc' }],
    take: 500,
  });
  const rated = await ratings(
    db,
    'routes',
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...summary(r, rated.get(r.id) ?? null), status: r.status }));
}

export async function lineOf(db: Db, id: string): Promise<Line> {
  const [row] = await db.$queryRaw<{ json: string | null }[]>`
    SELECT ST_AsGeoJSON(geom, 6) AS json FROM "Route" WHERE id = ${id}::uuid`;
  return row?.json ? (JSON.parse(row.json) as { coordinates: Line }).coordinates : [];
}

export async function fullRoute(
  db: Db,
  id: string,
  where: Prisma.RouteWhereInput = {},
): Promise<AdminRoute | null> {
  const r = await db.route.findFirst({ where: { ...where, id }, include: { photos } });
  if (!r) return null;
  const [line, rated] = await Promise.all([lineOf(db, id), ratings(db, 'routes', [id])]);
  return {
    ...summary(r, rated.get(id) ?? null),
    minAltitudeM: r.minAltitudeM,
    difficultyBreakdown: (r.difficultyBreakdown ?? []) as CuratedRoute['difficultyBreakdown'],
    line,
    locked: false,
    photos: r.photos.map((p) => ({
      id: p.id,
      caption: p.caption,
      thumbUrl: routePhotoUrl(p.id, 'thumb'),
      mediumUrl: routePhotoUrl(p.id, 'medium'),
      width: p.width,
      height: p.height,
    })),
    status: r.status,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** The line and everything computed from it change together. */
export async function setLine(
  db: Db,
  id: string,
  line: readonly (readonly [number, number])[],
  f: RouteFacts,
): Promise<void> {
  const json = JSON.stringify({ type: 'LineString', coordinates: line });
  await db.$executeRaw`
    UPDATE "Route" SET geom = ST_SetSRID(ST_GeomFromGeoJSON(${json}), 4326) WHERE id = ${id}::uuid`;
  await db.route.update({
    where: { id },
    data: {
      distanceM: f.distanceM,
      elevGainM: f.heights?.gainM ?? null,
      minAltitudeM: f.heights?.minM ?? null,
      maxAltitudeM: f.heights?.maxM ?? null,
      maxGradePct: f.heights?.maxGradePct ?? null,
      difficultyAuto: f.difficulty.score,
      difficultyBreakdown: f.difficulty.breakdown as unknown as Prisma.InputJsonValue,
    },
  });
}
