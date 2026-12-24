import type { LatLon } from '@ride/shared';
import { bearingDeg, haversineM, headingDelta, lerp } from './index';

export interface Sampled {
  points: LatLon[];
  /** distance of each point from the start */
  distM: number[];
}

/** The same line with equal steps of `stepM` or a little less; first and last point stay exactly in place. */
export function resample(line: readonly LatLon[], stepM: number): Sampled {
  const pts: LatLon[] = [];
  const cum: number[] = [];
  for (const p of line) {
    const last = pts.at(-1);
    const d = last ? haversineM(last, p) : 0;
    if (last && d === 0) continue;
    pts.push(p);
    cum.push((cum.at(-1) ?? 0) + d);
  }
  const total = cum.at(-1) ?? 0;
  if (total === 0) return { points: pts, distM: cum };

  const n = Math.ceil(total / stepM - 1e-3);
  const points = [pts[0]!];
  const distM = [0];
  let seg = 1;
  for (let i = 1; i < n; i++) {
    const d = (i / n) * total;
    while (cum[seg]! < d) seg++;
    const from = cum[seg - 1]!;
    points.push(lerp(pts[seg - 1]!, pts[seg]!, (d - from) / (cum[seg]! - from)));
    distM.push(d);
  }
  points.push(pts.at(-1)!);
  distM.push(total);
  return { points, distM };
}

/** Turn at every inner point: degrees (unsigned) and the length of road it is spread over. */
function turns(points: readonly LatLon[]): { deg: number; overM: number }[] {
  const out: { deg: number; overM: number }[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
    out.push({
      deg: Math.abs(headingDelta(bearingDeg(a, b), bearingDeg(b, c))),
      overM: (haversineM(a, b) + haversineM(b, c)) / 2,
    });
  }
  return out;
}

/** Bend radius at each point (Infinity where straight, and at both ends). */
export function turnRadiusM(points: readonly LatLon[]): number[] {
  const inner = turns(points).map(({ deg, overM }) =>
    deg === 0 ? Infinity : overM / ((deg * Math.PI) / 180),
  );
  return points.map((_, i) => inner[i - 1] ?? Infinity);
}

/** Total turning per kilometre, left and right alike. A motorway is ~10, a pass with hairpins 300+. */
export function curvatureDegPerKm(points: readonly LatLon[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += haversineM(points[i - 1]!, points[i]!);
  if (length === 0) return 0;
  return turns(points).reduce((sum, t) => sum + t.deg, 0) / (length / 1000);
}

/** Linear fill between known values; ends repeat the nearest one. null = nothing is known. */
export function fillGaps(values: readonly (number | null)[]): number[] | null {
  const known = values.flatMap((v, i) => (v === null ? [] : [i]));
  if (known.length === 0) return null;
  let k = 0;
  return values.map((v, i) => {
    if (v !== null) return v;
    while (k < known.length - 1 && known[k + 1]! <= i) k++;
    const a = known[k]!;
    const b = known[k + 1];
    if (i < a || b === undefined) return values[a]!;
    return values[a]! + ((values[b]! - values[a]!) * (i - a)) / (b - a);
  });
}

/** Moving average over ±half points; the window shrinks at the ends so they stay in place. */
export function smooth(values: readonly number[], half: number): number[] {
  return values.map((_, i) => {
    const h = Math.min(half, i, values.length - 1 - i);
    let sum = 0;
    for (let j = i - h; j <= i + h; j++) sum += values[j]!;
    return sum / (2 * h + 1);
  });
}

/**
 * Sum of climbs, one height at a time. Rises smaller than `thresholdM` are noise and don't count:
 * after a counted climb the next one starts at its top, after a descent at the lowest point.
 */
export class GainCounter {
  gainM = 0;
  private ref: number | null = null;
  constructor(private readonly thresholdM = 10) {}
  add(elevationM: number): void {
    if (this.ref === null || elevationM < this.ref) this.ref = elevationM;
    else if (elevationM - this.ref >= this.thresholdM) {
      this.gainM += elevationM - this.ref;
      this.ref = elevationM;
    }
  }
}

export function elevationGainM(elevations: readonly number[], thresholdM = 10): number {
  const counter = new GainCounter(thresholdM);
  for (const e of elevations) counter.add(e);
  return counter.gainM;
}

/** Steepest average grade (up or down, in percent) over any stretch of at least `windowM`. */
export function maxSustainedGradePct(
  distM: readonly number[],
  elevations: readonly number[],
  windowM: number,
): number {
  const total = (distM.at(-1) ?? 0) - (distM[0] ?? 0);
  if (total === 0) return 0;
  const window = Math.min(windowM, total);
  let max = 0;
  let j = 0;
  for (let i = 0; i < distM.length; i++) {
    while (j < distM.length && distM[j]! - distM[i]! < window - 1e-6) j++;
    if (j === distM.length) break;
    const grade = Math.abs(elevations[j]! - elevations[i]!) / (distM[j]! - distM[i]!);
    max = Math.max(max, grade * 100);
  }
  return max;
}
