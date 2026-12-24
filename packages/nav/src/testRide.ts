/** Tests only: made-up roads on a flat grid, and riders that send one GPS fix a second. */
import type { LatLon } from '@ride/shared';
import type { Fix, ManeuverInput, RouteInput } from './route';

const M_PER_DEG = (Math.PI / 180) * 6_371_008.8;
const O = { lat: 36, lon: 51 };
/** a point `x` metres east and `y` metres north of the origin */
export const at = (x: number, y: number): LatLon => ({
  lat: O.lat + y / M_PER_DEG,
  lon: O.lon + x / (M_PER_DEG * Math.cos((O.lat * Math.PI) / 180)),
});
export type XY = [number, number];

/** A route along corners; `types` names the maneuver at each inner corner ('' = none). */
export function road(corners: XY[], types: (Partial<ManeuverInput> | null)[] = []): RouteInput {
  const geometry = corners.map(([x, y]): [number, number] => {
    const p = at(x, y);
    return [p.lon, p.lat];
  });
  let d = 0;
  const maneuvers: ManeuverInput[] = [
    { type: 'depart', location: at(...corners[0]!), distanceFromStartM: 0 },
  ];
  const along = [0];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1]!, corners[i]!];
    d += Math.hypot(b[0] - a[0], b[1] - a[1]);
    along.push(d);
    const next = corners[i + 1];
    if (!next) break;
    const m = types[i - 1];
    if (m === null) continue;
    const h1 = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const h2 = Math.atan2(next[0] - b[0], next[1] - b[1]);
    let turnDeg = Math.round(((h2 - h1) * 180) / Math.PI);
    if (turnDeg > 180) turnDeg -= 360;
    if (turnDeg <= -180) turnDeg += 360;
    maneuvers.push({
      type: 'turn',
      turnDeg,
      location: at(...b),
      distanceFromStartM: d,
      ...m,
    });
  }
  maneuvers.push({ type: 'arrive', location: at(...corners.at(-1)!), distanceFromStartM: d });
  return {
    geometry,
    distanceM: d,
    waypoints: [at(...corners[0]!), at(...corners.at(-1)!)],
    maneuvers,
    profile: { distM: [0, d], etaS: [0, d / 20] },
  };
}

/** Fixes along `path`, one a second. */
export function* ride(
  path: XY[],
  kph: number,
  opts: { t?: number; accuracyM?: number; skipS?: number } = {},
): Generator<Fix> {
  const mps = kph / 3.6;
  let t = opts.t ?? 0;
  let carry = 0;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const headingDeg = ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;
    let d = carry;
    for (; d <= len; d += mps * (opts.skipS ?? 1)) {
      const f = d / len;
      yield {
        ...at(a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])),
        t,
        speedMps: mps,
        headingDeg,
        accuracyM: opts.accuracyM ?? 5,
      };
      t += 1000 * (opts.skipS ?? 1);
    }
    carry = d - len;
  }
}
