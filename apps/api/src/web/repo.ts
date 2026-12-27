import {
  rankHits,
  searchWords,
  type MapPlaces,
  type SearchAnswer,
  type SitemapEntries,
} from '@ride/shared';
import { liveSponsors } from '../ads/repo';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

/** candidates per kind before they are ranked, like on the phone */
const CANDIDATES = 300;
const MAP_LIMIT = 1500;

const startsWithAll = (words: string[]) =>
  Prisma.join(
    words.map((w) => Prisma.sql`"searchName" LIKE ${`% ${w.replace(/[\\%_]/g, '\\$&')}%`}`),
    ' AND ',
  );

// ponytail: reads every name (a few ms for tens of thousands); a pg_trgm index when it gets slow
export async function searchWeb(db: PrismaClient, q: string): Promise<SearchAnswer> {
  const words = searchWords(q);
  if (!words.length) return { routes: [], hits: [] };
  const [places, settlements, published] = await Promise.all([
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT id::text, "categoryKey" AS category, name, ST_Y(point) AS lat, ST_X(point) AS lon,
             phone, "openingHours" AS opening_hours, verified::int AS verified, '[]' AS fuel_types
      FROM "Place" WHERE point IS NOT NULL AND ${startsWithAll(words)}
      ORDER BY verified DESC, name LIMIT ${CANDIDATES}`,
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT "osmId" AS id, kind, name, "nameFa" AS name_fa, population,
             ST_Y(point) AS lat, ST_X(point) AS lon
      FROM "Settlement" WHERE point IS NOT NULL AND ${startsWithAll(words)}
      ORDER BY population DESC NULLS LAST, name LIMIT ${CANDIDATES}`,
    db.route.findMany({
      where: { status: 'published' },
      select: { slug: true, title: true },
      orderBy: { title: 'asc' },
    }),
  ]);
  const ranked = rankHits(q, settlements, places, 20);
  const marks = new Map(
    (
      await liveSponsors(
        db,
        ranked.filter((h) => h.kind === 'place').map((h) => h.id),
      )
    ).map(({ placeId, ...mark }) => [placeId, mark]),
  );
  return {
    routes: published
      .filter(({ title }) => {
        const own = searchWords(title);
        return words.every((w) => own.some((o) => o.startsWith(w)));
      })
      .slice(0, 5),
    hits: ranked.map((h) =>
      h.kind === 'settlement'
        ? h
        : {
            kind: 'place',
            id: h.id,
            name: h.name,
            lat: h.lat,
            lon: h.lon,
            category: h.place.category,
            verified: h.place.verified,
            sponsored: marks.get(h.id) ?? null,
          },
    ),
  };
}

export async function mapPlaces(
  db: PrismaClient,
  [minLon, minLat, maxLon, maxLat]: [number, number, number, number],
  category?: string,
): Promise<MapPlaces> {
  const rows = await db.$queryRaw<Omit<MapPlaces['places'][number], 'sponsored'>[]>`
    SELECT id::text, name, "categoryKey" AS category, verified,
           ST_Y(point) AS lat, ST_X(point) AS lon
    FROM "Place"
    WHERE point && ST_MakeEnvelope(${minLon}, ${minLat}, ${maxLon}, ${maxLat}, 4326)
      ${category ? Prisma.sql`AND "categoryKey" = ${category}` : Prisma.empty}
    ORDER BY verified DESC, id LIMIT ${MAP_LIMIT + 1}`;
  const places = rows.slice(0, MAP_LIMIT);
  const paid = new Set(
    (
      await liveSponsors(
        db,
        places.map((p) => p.id),
      )
    ).map((s) => s.placeId),
  );
  return {
    more: rows.length > MAP_LIMIT,
    places: places.map((p) => ({ ...p, sponsored: paid.has(p.id) })),
  };
}

/** a sitemap file holds 50 000 addresses at most */
const SITEMAP_MAX = 45_000;
export async function sitemapEntries(db: PrismaClient): Promise<SitemapEntries> {
  const recent = { orderBy: { updatedAt: 'desc' }, take: SITEMAP_MAX } as const;
  const [places, routes] = await Promise.all([
    db.place.findMany({ select: { id: true, updatedAt: true }, ...recent }),
    db.route.findMany({
      where: { status: 'published' },
      select: { slug: true, updatedAt: true },
      ...recent,
    }),
  ]);
  const iso = <T extends { updatedAt: Date }>(r: T) => ({
    ...r,
    updatedAt: r.updatedAt.toISOString(),
  });
  return { places: places.map(iso), routes: routes.map(iso) };
}
