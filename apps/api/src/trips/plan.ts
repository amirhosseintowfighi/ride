import { randomUUID } from 'node:crypto';
import {
  bearingDeg,
  curvatureDegPerKm,
  elevationGainM,
  fillGaps,
  lineLengthM,
  maxSustainedGradePct,
  resample,
  smooth,
  turnRadiusM,
  type Sampled,
} from '@ride/geo';
import {
  difficulty,
  fuelRange,
  headwindMs,
  MIN_KNOWN_SHARE,
  planFuelStops,
  predictFuel,
  rankAlternatives,
  rideScore,
  speedProfile,
  valueAt,
  weatherAlerts,
  weatherRisk,
  weatherSamplePoints,
  worstSegments,
  type FuelBike,
  type RoadStep,
} from '@ride/models';
import {
  normalizeFa,
  isInIranBbox,
  type LatLon,
  type planTripBodySchema,
  type PlanWarning,
  type rerouteBodySchema,
  type Rerouted,
  type TripOptions,
  type TripPlan,
} from '@ride/shared';
import type { z } from 'zod';
import type { MotorcycleModel, UserMotorcycle } from '../generated/prisma/client';
import type { PrismaClient } from '../generated/prisma/client';
import { AppError } from '../lib/errors';
import type { Providers } from '../providers';
import type { RoadSegmentAttributes } from '../providers/roadAttributes';
import type { RouteResult } from '../providers/routing';
import type { WeatherSample } from '../providers/weather';
import { placesNearRoute, remotenessKm } from './nearRoute';

const STEP_M = 50;
const MAX_STEPS = 20_000;
const PROFILE_POINTS = 400;
/** Less than this on a closed road is a matching error next to a motorway, not a route on it. */
export const BANNED_MIN_M = 300;
/**
 * How much of the route runs on roads the routing service itself calls آزادراه. Our road data covers
 * few regions, and Neshan has no option to avoid motorways (D-046).
 */
export function namedMotorwayM({ maneuvers, distanceM }: RouteResult): number {
  return maneuvers.reduce((m, step, i) => {
    const name = normalizeFa(step.roadName ?? '').replace(/[\s\u200c]/g, '');
    if (!/[اآ]زادراه/.test(name)) return m;
    return m + (maneuvers[i + 1]?.distanceFromStartM ?? distanceM) - step.distanceFromStartM;
  }, 0);
}

/** Bridges, tunnels and cliffs beside the road give the height model impossible grades. */
const MAX_GRADE_PCT = 18;
const DEFAULT_RIDER_KG = 80;

export type PlanInput = z.output<typeof planTripBodySchema>;
export interface PlanContext {
  prisma: PrismaClient;
  providers: Providers;
  rider: { weightKg: number | null };
  bike: (UserMotorcycle & { model: MotorcycleModel }) | null;
  now?: Date;
}

const unprocessable = (code: string) => new AppError(422, code);
const round = (v: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};
const lonLat = (line: readonly LatLon[]) =>
  line.map((p): [number, number] => [round(p.lon, 5), round(p.lat, 5)]);

/** One alternative with road data and our own riding time. */
interface Candidate extends Sampled {
  id: string;
  route: RouteResult;
  steps: RoadStep[];
  v: number[];
  etaS: number[];
  distanceM: number;
  curvature: number;
  knownShare: number;
  unpavedShare: number | null;
  trunkShare: number | null;
  bannedM: number;
}

/** Untagged main roads are paved in OSM practice; below that an untagged surface is unknown. */
function surfaceOf(s: RoadSegmentAttributes): RoadStep['surface'] {
  if (s.surface !== 'unknown') return s.surface;
  return ['motorway', 'trunk', 'primary', 'secondary'].includes(s.highway) ? 'paved' : 'unknown';
}

function candidate(
  id: string,
  route: RouteResult,
  sampled: Sampled,
  attributes: readonly RoadSegmentAttributes[],
  cruiseKph: number,
): Candidate {
  const { points, distM } = sampled;
  const distanceM = distM.at(-1)!;
  const radius = turnRadiusM(points);
  const steps: RoadStep[] = [];
  let known = 0;
  let unpaved = 0;
  let trunk = 0;
  let bannedM = 0;
  for (const a of attributes)
    for (let i = a.fromIndex; i < a.toIndex; i++) {
      const lengthM = distM[i + 1]! - distM[i]!;
      const surface = surfaceOf(a);
      steps.push({ lengthM, highway: a.highway, surface, radiusM: radius[i]! });
      if (a.highway !== 'unknown' && surface !== 'unknown') known += lengthM;
      if (surface === 'unpaved') unpaved += lengthM;
      if (a.highway === 'trunk') trunk += lengthM;
      if (a.motorcycleBanned) bannedM += lengthM;
    }
  const knownShare = known / distanceM;
  const share = (m: number) => (knownShare >= MIN_KNOWN_SHARE ? round(m / known, 3) : null);
  return {
    id,
    route,
    points,
    distM,
    steps,
    ...speedProfile(steps, cruiseKph),
    distanceM,
    curvature: curvatureDegPerKm(points),
    knownShare,
    unpavedShare: share(unpaved),
    trunkShare: share(trunk),
    bannedM,
  };
}

/** Elevation at every point of the route; null when the provider fails or knows less than half. */
async function elevationAlong(
  providers: Providers,
  { points, distM }: Sampled,
): Promise<number[] | null> {
  const total = distM.at(-1)!;
  // the height model has ~90 m cells and real APIs answer 100 points a call
  const every = Math.max(1, Math.round(Math.max(200, total / 1000) / (distM[1]! - distM[0]!)));
  const idx = points.map((_, i) => i).filter((i) => i % every === 0 || i === points.length - 1);
  try {
    const raw = await providers.elevation.elevations(idx.map((i) => points[i]!));
    if (raw.filter((e) => e !== null).length < raw.length / 2) return null;
    const known = smooth(fillGaps(raw)!, 1);
    const at = idx.map((i) => distM[i]!);
    return distM.map((d) => valueAt(at, known, d));
  } catch {
    return null;
  }
}

async function weatherAlong(
  providers: Providers,
  c: Candidate,
  departAt: Date,
  now: Date,
): Promise<{ plan: NonNullable<TripPlan['weather']>; samples: WeatherSample[] } | null> {
  const where = weatherSamplePoints(c.distM, c.etaS).map((s) => {
    const i = c.distM.findIndex((d) => d >= s.atM - 1e-6);
    return {
      ...s,
      location: c.points[i === -1 ? c.points.length - 1 : i]!,
      at: new Date(departAt.getTime() + s.etaS * 1000),
    };
  });
  let samples: WeatherSample[];
  try {
    samples = await providers.weather.hourly(where.map(({ location, at }) => ({ location, at })));
  } catch {
    return null;
  }
  const points = samples.map((s, i) => ({
    lat: round(where[i]!.location.lat, 5),
    lon: round(where[i]!.location.lon, 5),
    atM: round(where[i]!.atM),
    etaAt: where[i]!.at.toISOString(),
    tempC: s.tempC,
    precipMm: s.precipMm,
    precipProbPct: s.precipProbPct,
    windKph: s.windKph,
    gustKph: s.gustKph,
    windFromDeg: s.windFromDeg,
    visibilityM: s.visibilityM,
  }));
  return {
    samples,
    plan: {
      fetchedAt: now.toISOString(),
      points,
      alerts: weatherAlerts(points),
      worstAtM: worstSegments(points).map((p) => p.atM),
      score: rideScore(points),
    },
  };
}

function fuelBike(bike: NonNullable<PlanContext['bike']>): FuelBike {
  const tank = (bike.overrides as { tankL?: unknown } | null)?.tankL;
  return { ...bike.model, tankL: typeof tank === 'number' ? tank : bike.model.tankL };
}

/** Routes from the service, with آزادراه left out and the rider's preference first. */
async function rankedRoutes(
  { waypoints, options, departAt }: { waypoints: LatLon[]; options: TripOptions; departAt: Date },
  providers: Providers,
) {
  if (!waypoints.every(isInIranBbox)) throw unprocessable('outside_iran');
  if (lineLengthM(waypoints) < 100) throw unprocessable('route_too_short');
  let routes: RouteResult[];
  try {
    routes = await providers.routing.route({
      waypoints,
      avoidMotorway: true,
      avoidTrunk: options.avoidHighways,
      avoidUnpaved: options.unpaved === 'avoid',
      avoidFerries: true,
      alternatives: 2,
      departAt,
    });
  } catch (e) {
    throw new AppError(502, 'routing_unavailable', (e as Error).message);
  }
  if (routes.length === 0) throw unprocessable('no_route');

  const candidates = await Promise.all(
    routes.map(async (route, i) => {
      const step = Math.max(STEP_M, lineLengthM(route.geometry) / MAX_STEPS);
      const sampled = resample(route.geometry, step);
      const attributes = await providers.roadAttributes.attributesAlong(sampled.points);
      return candidate(String(i), route, sampled, attributes, options.cruiseKph);
    }),
  );
  const ranking = rankAlternatives(
    candidates.map((c) => ({
      id: c.id,
      durationS: c.etaS.at(-1)!,
      curvatureDegPerKm: c.curvature,
      unpavedShare: c.unpavedShare,
      trunkShare: c.trunkShare,
      knownShare: c.knownShare,
      hasMotorway: Math.max(c.bannedM, namedMotorwayM(c.route)) >= BANNED_MIN_M,
    })),
    {
      preferCurvy: options.preferCurvy,
      preferUnpaved: options.unpaved === 'prefer',
      avoidUnpaved: options.unpaved === 'avoid',
      avoidTrunk: options.avoidHighways,
    },
  );
  const ranked = ranking.order.map((id) => candidates[Number(id)]!);
  if (ranked.length === 0) throw unprocessable('only_motorway_routes');
  return { ranked, ranking };
}

/** The chart points of the route, and the arrays the phone works with. */
function profilePoints({ points, distM }: Sampled): { shown: number[]; distM: number[] } {
  const n = Math.min(PROFILE_POINTS, points.length);
  const shown = Array.from({ length: n }, (_, i) =>
    Math.round((i * (points.length - 1)) / (n - 1)),
  );
  return { shown, distM: shown.map((i) => round(distM[i]!)) };
}

/** Neither the road data nor the service's road names could rule آزادراه out. */
function roadWarnings(c: Candidate): Set<PlanWarning> {
  const warnings = new Set<PlanWarning>(c.route.warnings);
  if (c.knownShare < MIN_KNOWN_SHARE) {
    warnings.add('surface_unknown');
    if (!warnings.has('mock_geometry')) warnings.add('motorway_unchecked');
  }
  return warnings;
}

/** A rider left the planned way: only routing, so a wrong turn costs one call to one service. */
export async function rerouteTrip(
  { waypoints, options }: z.output<typeof rerouteBodySchema>,
  providers: Providers,
): Promise<Rerouted> {
  const { ranked } = await rankedRoutes({ waypoints, options, departAt: new Date() }, providers);
  const c = ranked[0]!;
  const { shown, distM } = profilePoints(c);
  return {
    provider: c.route.provider,
    warnings: [...roadWarnings(c)],
    waypoints,
    distanceM: round(c.distanceM),
    durationS: round(c.etaS.at(-1)!),
    geometry: lonLat(c.route.geometry),
    maneuvers: c.route.maneuvers,
    profile: { distM, etaS: shown.map((i) => round(c.etaS[i]!)) },
  };
}

export async function planTrip(input: PlanInput, ctx: PlanContext): Promise<TripPlan> {
  const { prisma, providers } = ctx;
  const now = ctx.now ?? new Date();
  const departAt = input.departAt ? new Date(input.departAt) : now;
  if (departAt.getTime() < now.getTime() - 3_600_000) throw unprocessable('depart_in_past');

  const { options } = input;
  const { ranked, ranking } = await rankedRoutes(
    { waypoints: input.waypoints, options, departAt },
    providers,
  );
  const c = ranked[input.pick];
  if (!c) throw unprocessable('no_such_alternative');
  const { points, distM, etaS, distanceM } = c;
  const durationS = etaS.at(-1)!;

  const [elevations, weather, near, remote, regions] = await Promise.all([
    elevationAlong(providers, c),
    weatherAlong(providers, c, departAt, now),
    placesNearRoute(prisma, points, distM),
    remotenessKm(prisma, points, distM),
    providers.roadAttributes.regions(),
  ]);

  const warnings = roadWarnings(c);
  if (!elevations) warnings.add('elevation_unavailable');
  else if (providers.elevation.name === 'mock') warnings.add('mock_elevation');
  if (weather && providers.weather.name === 'mock') warnings.add('mock_weather');
  if (!weather) warnings.add('weather_unavailable');
  else if (!weather.plan.score) warnings.add('weather_beyond_forecast');

  const elevation = elevations && {
    gainM: round(elevationGainM(elevations)),
    minM: round(elevations.reduce((a, b) => Math.min(a, b))),
    maxM: round(elevations.reduce((a, b) => Math.max(a, b))),
    maxGradePct: round(Math.min(MAX_GRADE_PCT, maxSustainedGradePct(distM, elevations, 500)), 1),
  };

  const risks = (weather?.plan.points ?? []).map(weatherRisk).filter((r) => r !== null);
  const { score, breakdown, unknown } = difficulty({
    distanceKm: distanceM / 1000,
    elevationGainM: elevation?.gainM ?? null,
    maxGradePct: elevation?.maxGradePct ?? null,
    curvatureDegPerKm: c.curvature,
    unpavedShare: c.unpavedShare,
    maxAltitudeM: elevation?.maxM ?? null,
    remotenessKm: remote,
    month: departAt.getUTCMonth() + 1,
    weatherRisk: risks.length > 0 ? Math.max(...risks) : null,
  });

  // the charts, and the arrays the phone re-plans fuel with
  const { shown, distM: profileDistM } = profilePoints(c);

  let fuel: TripPlan['fuel'] = null;
  if (ctx.bike) {
    const bike = fuelBike(ctx.bike);
    let w = 0;
    const predicted = predictFuel({
      bike,
      load: {
        riderKg: ctx.rider.weightKg ?? DEFAULT_RIDER_KG,
        luggageKg: ctx.bike.luggageKg,
        passengerKg: input.passengerKg,
      },
      windKnown: weather?.plan.score != null,
      calibration: {
        factor: ctx.bike.calibrationFactor,
        spread: ctx.bike.calibrationSpread,
        calibrated: ctx.bike.calibrationN >= 2 && ctx.bike.calibrationKm >= 300,
      },
      segments: c.steps.map((s, i) => {
        const at = weather?.plan.points;
        while (at && w < at.length - 1 && at[w + 1]!.atM <= distM[i]!) w++;
        const sample = weather?.samples[w];
        const grade = elevations ? ((elevations[i + 1]! - elevations[i]!) / s.lengthM) * 100 : 0;
        return {
          lengthM: s.lengthM,
          v0: c.v[i]!,
          v1: c.v[i + 1]!,
          gradePct: Math.max(-MAX_GRADE_PCT, Math.min(MAX_GRADE_PCT, grade)),
          altitudeM: elevations?.[i] ?? 0,
          tempC: sample?.tempC ?? 15,
          headwindMs: headwindMs(
            sample?.windKph ?? null,
            sample?.windFromDeg ?? null,
            bearingDeg(points[i]!, points[i + 1]!),
          ),
          surface: s.surface,
        };
      }),
    });
    const startL = Math.min(input.startFuelL ?? bike.tankL, bike.tankL);
    const reserveL = bike.tankL * bike.reserveFraction;
    const curve = {
      distM: profileDistM,
      cumHighL: shown.map((i) => round(predicted.cumHighL[i]!, 3)),
    };
    fuel = {
      bikeId: ctx.bike.id,
      tankL: bike.tankL,
      reserveL,
      startL,
      calibrated: predicted.calibrated,
      paramSource: ctx.bike.model.paramSource,
      lowL: round(predicted.lowL, 2),
      medianL: round(predicted.medianL, 2),
      highL: round(predicted.highL, 2),
      per100: {
        low: round(predicted.per100.low, 1),
        median: round(predicted.per100.median, 1),
        high: round(predicted.per100.high, 1),
      },
      cumHighL: curve.cumHighL,
      stations: near.stations,
      range: fuelRange({ ...curve, startL, reserveL }),
      stops: planFuelStops({
        ...curve,
        startL,
        reserveL,
        tankL: bike.tankL,
        stations: near.stations.map(({ id, atM, detourM }) => ({ id, atM, detourM })),
      }),
    };
  }

  return {
    planId: randomUUID(),
    createdAt: now.toISOString(),
    waypoints: input.waypoints,
    options,
    departAt: departAt.toISOString(),
    arriveAt: new Date(departAt.getTime() + durationS * 1000).toISOString(),
    providers: {
      routing: c.route.provider,
      elevation: providers.elevation.name,
      weather: providers.weather.name,
      roadAttributes: providers.roadAttributes.name,
    },
    warnings: [...warnings],
    preference: ranking.applied,
    droppedMotorway: ranking.dropped.length,
    alternatives: ranked.map((a) => ({
      distanceM: round(a.distanceM),
      durationS: round(a.etaS.at(-1)!),
      curvatureDegPerKm: round(a.curvature),
      unpavedShare: a.unpavedShare,
      trunkShare: a.trunkShare,
      geometry: lonLat(a.route.geometry),
    })),
    picked: input.pick,
    distanceM: round(distanceM),
    durationS: round(durationS),
    geometry: lonLat(c.route.geometry),
    maneuvers: c.route.maneuvers,
    profile: {
      distM: profileDistM,
      etaS: shown.map((i) => round(etaS[i]!)),
      elevationM: elevations && shown.map((i) => round(elevations[i]!)),
    },
    elevation,
    roads: {
      knownShare: round(c.knownShare, 3),
      unpavedShare: c.unpavedShare,
      trunkShare: c.trunkShare,
      regions,
    },
    difficulty: { score, breakdown, unknown },
    fuel,
    weather: weather?.plan ?? null,
    places: near.places,
  };
}
