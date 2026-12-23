import { bearingDeg, haversineM, headingDelta } from '@ride/geo';
import type { LatLon } from '@ride/shared';

/** What navigation needs of a planned or recalculated route; TripPlan has all of it. */
export interface RouteInput {
  /** [lon, lat] */
  geometry: readonly (readonly [number, number])[];
  distanceM: number;
  waypoints: readonly LatLon[];
  maneuvers: readonly ManeuverInput[];
  profile: { distM: readonly number[]; etaS: readonly number[] };
}
export interface ManeuverInput {
  type: string;
  /** signed degrees, + = right */
  turnDeg?: number;
  location: LatLon;
  distanceFromStartM: number;
  roadName?: string;
  /** which exit of a roundabout, when the routing service says */
  exit?: number;
}

export interface NavManeuver {
  type: string;
  turnDeg?: number;
  exit?: number;
  roadName?: string;
  /** distance along our own line */
  atM: number;
}
export interface NavRoute {
  line: LatLon[];
  cumM: number[];
  bearings: number[];
  lengthM: number;
  maneuvers: NavManeuver[];
  /** start, stops and destination, with their place on the line */
  stops: { location: LatLon; atM: number }[];
  profile: RouteInput['profile'];
}

export interface Snap {
  /** distance along the route */
  alongM: number;
  /** distance from the route */
  offM: number;
  point: LatLon;
  /** direction of the route there */
  bearingDeg: number;
}

export interface Fix extends LatLon {
  /** milliseconds */
  t: number;
  speedMps: number | null;
  headingDeg: number | null;
  accuracyM: number | null;
}

/** Below this a phone's heading is noise. */
export const HEADING_MIN_MPS = 3;

export function navRoute(input: RouteInput): NavRoute {
  const line: LatLon[] = [];
  const cumM: number[] = [];
  const bearings: number[] = [];
  for (const [lon, lat] of input.geometry) {
    const p = { lat, lon };
    const last = line.at(-1);
    const d = last ? haversineM(last, p) : 0;
    if (last && d === 0) continue;
    if (last) bearings.push(bearingDeg(last, p));
    line.push(p);
    cumM.push((cumM.at(-1) ?? 0) + d);
  }
  if (line.length < 2) throw new RangeError('a route needs a line');
  const base = { line, cumM, bearings, lengthM: cumM.at(-1)! };
  // The provider measures its own line; ours is rounded, so its distances drift by a few metres
  // per 100 km. Find each maneuver on our line, near where it should be.
  const scale = input.distanceM > 0 ? base.lengthM / input.distanceM : 1;
  let after = 0;
  const place = (location: LatLon, expected: number | null): number => {
    const around = expected === null ? [after, Infinity] : [expected - 500, expected + 500];
    const s = snap(base, location, around[0], around[1]);
    after = Math.max(after, s.offM <= 50 ? s.alongM : (expected ?? s.alongM));
    return after;
  };
  const maneuvers = input.maneuvers.map((m) => ({
    type: m.type,
    ...(m.turnDeg !== undefined && { turnDeg: m.turnDeg }),
    ...(m.exit !== undefined && { exit: m.exit }),
    ...(m.roadName && { roadName: m.roadName }),
    atM: place(m.location, m.distanceFromStartM * scale),
  }));
  after = 0;
  const last = input.waypoints.length - 1;
  const stops = input.waypoints.map((location, i) => ({
    location,
    atM: i === 0 ? 0 : i === last ? base.lengthM : place(location, null),
  }));
  return { ...base, maneuvers, stops, profile: input.profile };
}

type Line = Pick<NavRoute, 'line' | 'cumM' | 'bearings' | 'lengthM'>;

const M_PER_DEG = (Math.PI / 180) * 6_371_008.8;

/**
 * The closest point of the route between two distances. With `like`, a close second that runs the
 * rider's way, near where they just were, beats the other leg of a hairpin.
 */
export function snap(
  route: Line,
  p: LatLon,
  fromM = 0,
  toM = Infinity,
  like?: { headingDeg: number | null; alongM: number | null },
): Snap {
  const { line, cumM, bearings } = route;
  const kx = M_PER_DEG * Math.cos((p.lat * Math.PI) / 180);
  let best: Snap | null = null;
  let bestScore = Infinity;
  for (let i = firstSegment(cumM, fromM); i < bearings.length; i++) {
    if (best && cumM[i]! > toM) break;
    const a = line[i]!;
    const b = line[i + 1]!;
    const ax = (a.lon - p.lon) * kx;
    const ay = (a.lat - p.lat) * M_PER_DEG;
    const dx = (b.lon - a.lon) * kx;
    const dy = (b.lat - a.lat) * M_PER_DEG;
    const f = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
    const offM = Math.hypot(ax + f * dx, ay + f * dy);
    const alongM = cumM[i]! + f * (cumM[i + 1]! - cumM[i]!);
    let score = offM;
    if (like?.headingDeg != null)
      score += (Math.abs(headingDelta(like.headingDeg, bearings[i]!)) / 180) * 40;
    if (like?.alongM != null) score += Math.abs(alongM - like.alongM) * 0.02;
    if (score < bestScore) {
      bestScore = score;
      best = {
        alongM,
        offM,
        point: { lat: a.lat + f * (b.lat - a.lat), lon: a.lon + f * (b.lon - a.lon) },
        bearingDeg: bearings[i]!,
      };
    }
  }
  return best!;
}

/** last segment that starts at or before `m` */
function firstSegment(cumM: readonly number[], m: number): number {
  let lo = 0;
  let hi = cumM.length - 2;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (cumM[mid]! <= m) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** how far ahead of the last known place a new fix is looked for first */
const AHEAD_M = 1500;
const BEHIND_M = 150;
/** within this the rider is on the road we think they are on */
const NEAR_M = 40;

/** Where on the route the rider is. `lastM`: where they were, null at the start. */
export function locate(route: NavRoute, fix: Fix, lastM: number | null): Snap {
  const moving = (fix.speedMps ?? 0) >= HEADING_MIN_MPS;
  const headingDeg = moving ? fix.headingDeg : null;
  if (lastM !== null) {
    const like = { headingDeg, alongM: lastM };
    const near = snap(route, fix, lastM - BEHIND_M, lastM + AHEAD_M, like);
    if (near.offM <= NEAR_M) return near;
  }
  // off the road we know: anywhere on the route counts, also further on after a shortcut
  return snap(route, fix, 0, Infinity, { headingDeg, alongM: null });
}

/** Riding time left, from the plan's own time profile. */
export function remainingS(route: NavRoute, alongM: number): number {
  const { distM, etaS } = route.profile;
  const total = etaS.at(-1) ?? 0;
  const length = distM.at(-1) ?? 0;
  if (length === 0) return 0;
  const d = Math.min(length, Math.max(0, (alongM / route.lengthM) * length));
  const i = distM.findIndex((x) => x >= d);
  if (i <= 0) return total;
  const f = (d - distM[i - 1]!) / (distM[i]! - distM[i - 1]!);
  return total - (etaS[i - 1]! + f * (etaS[i]! - etaS[i - 1]!));
}
