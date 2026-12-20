import { bearingDeg, haversineM, headingDelta, lerp } from '@ride/geo';
import type { LatLon } from '@ride/shared';
import { ProviderNotImplementedError } from './errors';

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

/** Neshan direction API adapter — implemented in M3 after verifying its current docs (PLAN D-002). */
export class NeshanRoutingProvider implements RoutingProvider {
  readonly name = 'neshan';
  constructor(_apiKey: string) {
    throw new ProviderNotImplementedError('routing:neshan', 'M3');
  }
  capabilities(): RoutingCapabilities {
    throw new ProviderNotImplementedError('routing:neshan', 'M3');
  }
  route(): Promise<RouteResult[]> {
    throw new ProviderNotImplementedError('routing:neshan', 'M3');
  }
}
