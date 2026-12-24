import {
  curvatureDegPerKm,
  elevationGainM,
  maxSustainedGradePct,
  resample,
  type Sampled,
} from '@ride/geo';
import { difficulty, MIN_KNOWN_SHARE, type Difficulty } from '@ride/models';
import type { LatLon } from '@ride/shared';
import type { PrismaClient } from '../generated/prisma/client';
import type { Providers } from '../providers';
import { elevationAlong, MAX_GRADE_PCT, round, STEP_M, surfaceOf } from '../trips/plan';
import { remotenessKm } from '../trips/nearRoute';

export interface Heights {
  gainM: number;
  minM: number;
  maxM: number;
  maxGradePct: number;
}
export interface RouteFacts {
  distanceM: number;
  heights: Heights | null;
  difficulty: Difficulty;
}

export const toPoints = (line: readonly (readonly [number, number])[]): LatLon[] =>
  line.map(([lon, lat]) => ({ lat, lon }));

export function facts(
  { points, distM }: Sampled,
  heights: Heights | null,
  known: { unpavedShare: number | null; remotenessKm: number | null },
): RouteFacts {
  const distanceM = distM.at(-1)!;
  return {
    distanceM: round(distanceM),
    heights,
    difficulty: difficulty({
      distanceKm: distanceM / 1000,
      elevationGainM: heights?.gainM ?? null,
      maxGradePct: heights?.maxGradePct ?? null,
      curvatureDegPerKm: curvatureDegPerKm(points),
      maxAltitudeM: heights?.maxM ?? null,
      month: null, // a curated route has no date; the planner adds season and weather
      weatherRisk: null,
      ...known,
    }),
  };
}

/** Everything a curated route claims about itself, from its line. Mock heights are never used. */
export async function evaluateLine(
  line: readonly (readonly [number, number])[],
  { prisma, providers }: { prisma: PrismaClient; providers: Providers },
): Promise<RouteFacts> {
  const sampled = resample(toPoints(line), STEP_M);
  const { points, distM } = sampled;
  const [elevations, roads, remote] = await Promise.all([
    providers.elevation.name === 'mock' ? null : elevationAlong(providers, sampled),
    providers.roadAttributes.attributesAlong(points),
    remotenessKm(prisma, points, distM),
  ]);
  let known = 0;
  let unpaved = 0;
  for (const r of roads) {
    const surface = surfaceOf(r);
    const m = distM[r.toIndex]! - distM[r.fromIndex]!;
    if (r.highway !== 'unknown' && surface !== 'unknown') known += m;
    if (surface === 'unpaved') unpaved += m;
  }
  return facts(
    sampled,
    elevations && {
      gainM: round(elevationGainM(elevations)),
      minM: round(elevations.reduce((a, b) => Math.min(a, b))),
      maxM: round(elevations.reduce((a, b) => Math.max(a, b))),
      maxGradePct: round(Math.min(MAX_GRADE_PCT, maxSustainedGradePct(distM, elevations, 500)), 1),
    },
    {
      unpavedShare: known / distM.at(-1)! >= MIN_KNOWN_SHARE ? round(unpaved / known, 3) : null,
      remotenessKm: remote,
    },
  );
}

/** Metres of the line on roads closed to motorcycles, as far as our road data knows. */
export async function bannedMetres(
  line: readonly (readonly [number, number])[],
  providers: Providers,
): Promise<number> {
  const { points, distM } = resample(toPoints(line), STEP_M);
  const roads = await providers.roadAttributes.attributesAlong(points);
  return roads
    .filter((r) => r.motorcycleBanned)
    .reduce((m, r) => m + distM[r.toIndex]! - distM[r.fromIndex]!, 0);
}
