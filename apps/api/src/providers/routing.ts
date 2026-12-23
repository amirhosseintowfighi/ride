import { bearingDeg, decodePolyline, haversineM, headingDelta, lerp } from '@ride/geo';
import type { LatLon } from '@ride/shared';
import { z } from 'zod';
import { ProviderError } from './errors';
import { ProviderHttpError } from './http';
import { neshanGet } from './neshan';

/**
 * Valhalla-ready routing contract. Real adapters translate these options to their API and report
 * anything they could not honour in `warnings` — never silently drop a preference (PLAN R2).
 */
export interface RouteRequest {
  /** start, …via, end — at least 2 */
  waypoints: LatLon[];
  /** Iranian law: motorcycles are never routed on آزادراه (motorway). Always true — not a user option. */
  avoidMotorway: true;
  /** «بدون بزرگراه» — avoid expressways (OSM highway=trunk) */
  avoidTrunk: boolean;
  avoidUnpaved: boolean;
  avoidFerries: boolean;
  /** number of alternatives wanted (provider may return fewer) */
  alternatives: number;
  departAt?: Date;
}

export type ManeuverType =
  | 'depart'
  | 'arrive'
  | 'waypoint'
  | 'turn'
  | 'continue'
  | 'roundabout'
  | 'fork'
  | 'merge'
  | 'uturn';

export interface Maneuver {
  type: ManeuverType;
  /** signed degrees, + = right. Present for turns. */
  turnDeg?: number;
  location: LatLon;
  /** distance along the whole route to this maneuver */
  distanceFromStartM: number;
  roadName?: string;
}

export interface RouteResult {
  geometry: LatLon[];
  distanceM: number;
  /** provider's own duration estimate (usually car-based); our ETA comes from the speed profile (M3) */
  providerDurationS: number;
  maneuvers: Maneuver[];
  provider: string;
  warnings: RouteWarning[];
}

export type RouteWarning =
  | 'alternatives_not_supported'
  | 'avoid_unpaved_not_supported'
  | 'avoid_trunk_not_supported'
  | 'motorcycle_profile_not_supported'
  | 'mock_geometry';

export interface RoutingCapabilities {
  maxWaypoints: number;
  alternatives: boolean;
  avoidTrunk: boolean;
  avoidUnpaved: boolean;
  /** true only for an on-device/offline engine (future Valhalla) */
  offline: boolean;
}

export interface RoutingProvider {
  readonly name: string;
  capabilities(): RoutingCapabilities;
  route(req: RouteRequest): Promise<RouteResult[]>;
}

/**
 * Deterministic mock: straight lines between waypoints, densified every ~250 m, 60 km/h.
 * Geometry is obviously synthetic and flagged with the `mock_geometry` warning.
 */
export class MockRoutingProvider implements RoutingProvider {
  readonly name = 'mock';

  capabilities(): RoutingCapabilities {
    return {
      maxWaypoints: 25,
      alternatives: false,
      avoidTrunk: false,
      avoidUnpaved: false,
      offline: false,
    };
  }

  async route(req: RouteRequest): Promise<RouteResult[]> {
    if (req.waypoints.length < 2) throw new RangeError('at least 2 waypoints required');
    if (req.waypoints.length > this.capabilities().maxWaypoints)
      throw new RangeError('too many waypoints');

    const geometry: LatLon[] = [req.waypoints[0]!];
    const maneuvers: Maneuver[] = [
      { type: 'depart', location: req.waypoints[0]!, distanceFromStartM: 0 },
    ];
    let distance = 0;

    for (let i = 1; i < req.waypoints.length; i++) {
      const a = req.waypoints[i - 1]!;
      const b = req.waypoints[i]!;
      const legM = haversineM(a, b);
      const steps = Math.max(1, Math.ceil(legM / 250));
      for (let s = 1; s <= steps; s++) geometry.push(lerp(a, b, s / steps));
      distance += legM;

      const isLast = i === req.waypoints.length - 1;
      if (isLast) {
        maneuvers.push({ type: 'arrive', location: b, distanceFromStartM: distance });
      } else {
        const next = req.waypoints[i + 1]!;
        const turnDeg = headingDelta(bearingDeg(a, b), bearingDeg(b, next));
        maneuvers.push({
          type: Math.abs(turnDeg) >= 30 ? 'turn' : 'waypoint',
          turnDeg: Math.round(turnDeg),
          location: b,
          distanceFromStartM: distance,
        });
      }
    }

    const warnings: RouteWarning[] = ['mock_geometry'];
    if (req.alternatives > 0) warnings.push('alternatives_not_supported');
    if (req.avoidUnpaved) warnings.push('avoid_unpaved_not_supported');
    if (req.avoidTrunk) warnings.push('avoid_trunk_not_supported');

    return [
      {
        geometry,
        distanceM: distance,
        providerDurationS: Math.round(distance / (60 / 3.6)),
        maneuvers,
        provider: this.name,
        warnings,
      },
    ];
  }
}

const amount = z.object({ value: z.number() });
const neshanDirectionSchema = z.object({
  routes: z.array(
    z.object({
      overview_polyline: z.object({ points: z.string() }).optional(),
      legs: z.array(
        z.object({
          distance: amount,
          duration: amount,
          steps: z.array(
            z.object({
              name: z.string().nullish(),
              type: z.string().nullish(),
              modifier: z.string().nullish(),
              distance: amount,
              polyline: z.string().nullish(),
              start_location: z.tuple([z.number(), z.number()]), // longitude first
            }),
          ),
        }),
      ),
    }),
  ),
});
type NeshanRoute = z.infer<typeof neshanDirectionSchema>['routes'][number];

const NESHAN_MANEUVER: Record<string, ManeuverType> = {
  depart: 'depart',
  arrive: 'arrive',
  turn: 'turn',
  'end of road': 'turn',
  fork: 'fork',
  'on ramp': 'fork',
  'off ramp': 'fork',
  merge: 'merge',
  roundabout: 'roundabout',
  rotary: 'roundabout',
  'roundabout turn': 'roundabout',
};

/**
 * Neshan direction API v4, with its motorcycle profile. It has no option to avoid motorways,
 * expressways or unpaved roads: planTrip checks the result for آزادراه itself.
 */
export class NeshanRoutingProvider implements RoutingProvider {
  readonly name = 'neshan';
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  capabilities(): RoutingCapabilities {
    return {
      maxWaypoints: 25, // our own limit; the docs name none
      alternatives: true,
      avoidTrunk: false,
      avoidUnpaved: false,
      offline: false,
    };
  }

  async route(req: RouteRequest): Promise<RouteResult[]> {
    if (req.waypoints.length < 2) throw new RangeError('at least 2 waypoints required');
    if (req.waypoints.length > this.capabilities().maxWaypoints)
      throw new RangeError('too many waypoints');

    const warnings: RouteWarning[] = [];
    if (req.avoidUnpaved) warnings.push('avoid_unpaved_not_supported');
    if (req.avoidTrunk) warnings.push('avoid_trunk_not_supported');
    let answer;
    try {
      answer = await this.ask(req, 'motorcycle');
    } catch (e) {
      // 400 = a parameter was refused; a car route is still usable, if we say so
      if (!(e instanceof ProviderHttpError) || e.status !== 400) throw e;
      answer = await this.ask(req, 'car');
      warnings.push('motorcycle_profile_not_supported');
    }
    if (req.alternatives > 0 && answer.routes.length === 1)
      warnings.push('alternatives_not_supported');
    return answer.routes
      .slice(0, 1 + req.alternatives)
      .map((r) => ({ ...this.read(r), provider: this.name, warnings }));
  }

  private ask(req: RouteRequest, type: 'motorcycle' | 'car') {
    const at = (p: LatLon) => `${p.lat},${p.lon}`;
    const via = req.waypoints.slice(1, -1).map(at).join('|');
    return neshanGet(
      'routing',
      '/v4/direction',
      {
        type,
        origin: at(req.waypoints[0]!),
        ...(via && { waypoints: via }),
        destination: at(req.waypoints.at(-1)!),
        alternative: String(req.alternatives > 0),
      },
      neshanDirectionSchema,
      this.apiKey,
      this.fetchFn,
    );
  }

  private read(route: NeshanRoute): Omit<RouteResult, 'provider' | 'warnings'> {
    const lines = route.legs.map((l) => l.steps.map((s) => decode(s.polyline)));
    let geometry = joined(lines.flat(2));
    if (geometry.length < 2) geometry = decode(route.overview_polyline?.points);
    if (geometry.length < 2)
      throw new ProviderError('routing:neshan', 'a route without a line', false);

    const maneuvers: Maneuver[] = [];
    let fromStart = 0;
    route.legs.forEach((leg, l) => {
      const lastLeg = l === route.legs.length - 1;
      leg.steps.forEach((step, i) => {
        // a via point is an arrival plus a departure: keep only the first, as a waypoint
        if (l > 0 && step.type === 'depart') {
          fromStart += step.distance.value;
          return;
        }
        let type =
          step.modifier === 'uturn' ? 'uturn' : (NESHAN_MANEUVER[step.type ?? ''] ?? 'continue');
        if (type === 'arrive' && !lastLeg) type = 'waypoint';
        const [lon, lat] = step.start_location;
        const turnDeg = i > 0 ? turnBetween(lines[l]![i - 1]!, lines[l]![i]!) : null;
        maneuvers.push({
          type,
          ...(turnDeg !== null && { turnDeg }),
          location: { lat, lon },
          distanceFromStartM: fromStart,
          ...(step.name && { roadName: step.name }),
        });
        fromStart += step.distance.value;
      });
    });
    return {
      geometry,
      distanceM: route.legs.reduce((m, l) => m + l.distance.value, 0),
      providerDurationS: route.legs.reduce((s, l) => s + l.duration.value, 0),
      maneuvers,
    };
  }
}

function decode(line: string | null | undefined): LatLon[] {
  try {
    return decodePolyline(line ?? '');
  } catch (cause) {
    throw new ProviderError('routing:neshan', 'a broken line', false, { cause });
  }
}

/** Steps share their end points: drop the doubles. */
const joined = (points: LatLon[]) =>
  points.filter((p, i) => i === 0 || p.lat !== points[i - 1]!.lat || p.lon !== points[i - 1]!.lon);

/** How far the road turns where one step ends and the next begins; null when a line is too short. */
function turnBetween(before: LatLon[], after: LatLon[]): number | null {
  if (before.length < 2 || after.length < 2) return null;
  return Math.round(
    headingDelta(bearingDeg(before.at(-2)!, before.at(-1)!), bearingDeg(after[0]!, after[1]!)),
  );
}
