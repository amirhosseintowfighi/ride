import type { DataSource, LatLon } from '@ride/shared';
import type { PrismaClient } from '../generated/prisma/client';

/** OSM-style classes; `unknown` is a valid, honest answer. */
export type HighwayClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'unclassified'
  | 'residential'
  | 'track'
  | 'unknown';
export type Surface = 'paved' | 'unpaved' | 'unknown';

export interface RoadSegmentAttributes {
  /** index range [from, to) into the queried geometry */
  fromIndex: number;
  toIndex: number;
  highway: HighwayClass;
  surface: Surface;
  /** آزادراه, or a road signed motorcycle=no */
  motorcycleBanned: boolean;
  source: DataSource;
}

export interface RoadRegion {
  key: string;
  nameFa: string;
}

export interface RoadAttributesProvider {
  readonly name: string;
  /** Classify a route geometry. Segments are contiguous and cover the whole line. */
  attributesAlong(geometry: LatLon[]): Promise<RoadSegmentAttributes[]>;
  /** where there is any road data; elsewhere every answer is `unknown` */
  regions(): Promise<RoadRegion[]>;
}

/** MOCK: reports every segment as `unknown` — the honest answer when we have no data. */
export class MockRoadAttributesProvider implements RoadAttributesProvider {
  readonly name = 'mock';
  async attributesAlong(geometry: LatLon[]): Promise<RoadSegmentAttributes[]> {
    if (geometry.length < 2) return [];
    return [
      {
        fromIndex: 0,
        toIndex: geometry.length - 1,
        highway: 'unknown',
        surface: 'unknown',
        motorcycleBanned: false,
        source: 'mock',
      },
    ];
  }
  async regions(): Promise<RoadRegion[]> {
    return [];
  }
}

/** Farther than this from the line is another road. */
const MATCH_M = 25;
/** Sum of the distances from both ends of a step: a road that only crosses the route fails this. */
const MATCH_ENDS_M = 40;

/**
 * The imported OSM road table. Each step of the line gets the road that runs closest to both of its
 * ends. Only regions with an import have data (`regions`); everywhere else the answer is `unknown`.
 */
export class PostgisOsmRoadAttributesProvider implements RoadAttributesProvider {
  readonly name = 'postgis-osm';
  constructor(private readonly prisma: PrismaClient) {}

  async attributesAlong(geometry: LatLon[]): Promise<RoadSegmentAttributes[]> {
    if (geometry.length < 2) return [];
    const from = geometry.slice(0, -1);
    const to = geometry.slice(1);
    const rows = await this.prisma.$queryRaw<
      { i: number; highway: HighwayClass; surface: Surface; banned: boolean }[]
    >`
      SELECT s.i::int AS i, r.highway, r.surface, r."motorcycleBanned" AS banned
      FROM unnest(${from.map((p) => p.lon)}::float8[], ${from.map((p) => p.lat)}::float8[],
                  ${to.map((p) => p.lon)}::float8[], ${to.map((p) => p.lat)}::float8[])
           WITH ORDINALITY AS s(lon0, lat0, lon1, lat1, i)
      CROSS JOIN LATERAL (
        SELECT ST_SetSRID(ST_MakePoint((lon0 + lon1) / 2, (lat0 + lat1) / 2), 4326) AS mid,
               ST_SetSRID(ST_MakePoint(lon0, lat0), 4326)::geography AS a,
               ST_SetSRID(ST_MakePoint(lon1, lat1), 4326)::geography AS b
      ) p
      CROSS JOIN LATERAL (
        SELECT w.highway, w.surface, w."motorcycleBanned",
               ST_Distance(w.geom::geography, p.a) + ST_Distance(w.geom::geography, p.b) AS ends
        FROM "RoadSegment" w
        WHERE w.geom && ST_Expand(p.mid, 0.0005)
          AND ST_DWithin(w.geom::geography, p.mid::geography, ${MATCH_M})
        ORDER BY ends, w."osmWayId" LIMIT 1
      ) r
      WHERE r.ends <= ${MATCH_ENDS_M}`;

    const found = new Map(rows.map((r) => [r.i - 1, r]));
    const out: RoadSegmentAttributes[] = [];
    for (let i = 0; i < from.length; i++) {
      const r = found.get(i);
      const next: RoadSegmentAttributes = {
        fromIndex: i,
        toIndex: i + 1,
        highway: r?.highway ?? 'unknown',
        surface: r?.surface ?? 'unknown',
        motorcycleBanned: r?.banned ?? false,
        source: 'osm',
      };
      const last = out.at(-1);
      if (
        last?.highway === next.highway &&
        last.surface === next.surface &&
        last.motorcycleBanned === next.motorcycleBanned
      )
        last.toIndex = next.toIndex;
      else out.push(next);
    }
    return out;
  }

  regions(): Promise<RoadRegion[]> {
    return this.prisma.province.findMany({
      where: { roadsImportedAt: { not: null } },
      select: { key: true, nameFa: true },
      orderBy: { key: 'asc' },
    });
  }
}
