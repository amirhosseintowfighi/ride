import { haversineM } from '@ride/geo';
import type { LatLon, TripPlan, TripStation } from '@ride/shared';
import type { PrismaClient } from '../generated/prisma/client';

const FUEL_CORRIDOR_M = 5000;
const PLACE_CORRIDOR_M = 2000;
/** road distance ≈ straight line × this, until a routing call replaces it */
const DETOUR_FACTOR = 1.4;
const REMOTENESS_EVERY_M = 5000;
/** remoteness is only answered when this much of the route lies in imported regions */
const REMOTENESS_MIN_COVERAGE = 0.8;

const wkt = (line: readonly LatLon[]) =>
  `LINESTRING(${line.map((p) => `${p.lon} ${p.lat}`).join(',')})`;

export interface NearRoute {
  stations: TripStation[];
  places: TripPlan['places'];
}

/** Places along the route: fuel within 5 km, everything else within 2 km. */
export async function placesNearRoute(
  prisma: PrismaClient,
  points: readonly LatLon[],
  distM: readonly number[],
): Promise<NearRoute> {
  const rows = await prisma.$queryRaw<
    {
      id: string;
      categoryKey: string;
      name: string;
      lat: number;
      lon: number;
      offM: number;
      fuelTypes: string[] | null;
    }[]
  >`
    WITH route AS (SELECT ST_Simplify(ST_GeomFromText(${wkt(points)}, 4326), 0.0002, true) AS line)
    SELECT p.id::text, p."categoryKey", p.name, ST_Y(p.point) AS lat, ST_X(p.point) AS lon,
           ST_Distance(p.point::geography, route.line::geography) AS "offM",
           f."fuelTypes"::text[] AS "fuelTypes"
    FROM route
    JOIN "Place" p ON p.point && ST_Expand(route.line, 0.06)
    LEFT JOIN "FuelStation" f ON f."placeId" = p.id
    WHERE ST_DWithin(p.point::geography, route.line::geography,
                     CASE WHEN p."categoryKey" = 'fuel' THEN ${FUEL_CORRIDOR_M}::float8 ELSE ${PLACE_CORRIDOR_M}::float8 END)
    ORDER BY "offM"
    LIMIT 500`;

  const atM = (p: LatLon) => {
    let best = 0;
    let bestD = Infinity;
    points.forEach((q, i) => {
      const d = haversineM(p, q);
      if (d < bestD) [best, bestD] = [i, d];
    });
    return Math.round(distM[best]!);
  };
  const near: NearRoute = { stations: [], places: [] };
  for (const { offM, fuelTypes, ...p } of rows) {
    const at = atM(p);
    near.places.push({ ...p, atM: at });
    const types = fuelTypes ?? [];
    // verified to sell no petrol; an empty list means nobody has checked (D-012)
    const noPetrol = types.length > 0 && !types.includes('regular') && !types.includes('super');
    if (p.categoryKey === 'fuel' && !noPetrol)
      near.stations.push({
        id: p.id,
        name: p.name,
        lat: p.lat,
        lon: p.lon,
        atM: at,
        detourM: Math.round(2 * offM * DETOUR_FACTOR),
        fuelTypes: types,
      });
  }
  near.stations.sort((a, b) => a.atM - b.atM);
  near.places.sort((a, b) => a.atM - b.atM);
  return near;
}

/**
 * How far from help the route gets: the largest distance (km) to the nearest settlement, fuel or
 * hospital. null outside the imported regions, where "nothing near" would only mean "no data".
 */
export async function remotenessKm(
  prisma: PrismaClient,
  points: readonly LatLon[],
  distM: readonly number[],
): Promise<number | null> {
  let next = 0;
  const probes = points.filter((_, i) => {
    if (distM[i]! < next && i !== points.length - 1) return false;
    next = distM[i]! + REMOTENESS_EVERY_M;
    return true;
  });
  const rows = await prisma.$queryRaw<{ covered: boolean; m: number | null }[]>`
    SELECT EXISTS (SELECT 1 FROM "Province" r WHERE ST_Intersects(r.geom, s.pt)) AS covered,
           LEAST(
             (SELECT x.point::geography <-> s.pt::geography FROM "Settlement" x
              ORDER BY x.point <-> s.pt LIMIT 1),
             (SELECT x.point::geography <-> s.pt::geography FROM "Place" x
              WHERE x."categoryKey" IN ('fuel', 'hospital') AND x.point IS NOT NULL
              ORDER BY x.point <-> s.pt LIMIT 1)
           ) AS m
    FROM (SELECT ST_SetSRID(ST_MakePoint(lon, lat), 4326) AS pt
          FROM unnest(${probes.map((p) => p.lon)}::float8[], ${probes.map((p) => p.lat)}::float8[]) AS t(lon, lat)) s`;
  const known = rows.filter((r) => r.covered && r.m !== null);
  if (known.length < rows.length * REMOTENESS_MIN_COVERAGE) return null;
  return Math.max(...known.map((r) => Number(r.m))) / 1000;
}
