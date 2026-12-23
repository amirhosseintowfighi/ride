import { onCurve, type Curve } from './curve';
import { valueAt } from './fuel';

const EVERY_M = 10_000;
const EVERY_S = 15 * 60;
const MAX_POINTS = 60;

export interface SamplePoint {
  atM: number;
  etaS: number;
}

/** Where to ask for the forecast: every 10 km or 15 minutes, whichever is denser, at most 60. */
export function weatherSamplePoints(
  distM: readonly number[],
  etaS: readonly number[],
): SamplePoint[] {
  const cost = [0];
  for (let i = 1; i < distM.length; i++)
    cost.push(
      cost[i - 1]! +
        Math.max((distM[i]! - distM[i - 1]!) / EVERY_M, (etaS[i]! - etaS[i - 1]!) / EVERY_S),
    );
  const total = cost.at(-1)!;
  const n = Math.min(MAX_POINTS - 1, Math.ceil(total - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => {
    const at = n === 0 ? 0 : (i / n) * total;
    return { atM: valueAt(cost, distM, at), etaS: valueAt(cost, etaS, at) };
  });
}

/** Wind against the rider in m/s. `fromDeg` is where the wind comes from. */
export function headwindMs(
  windKph: number | null,
  fromDeg: number | null,
  headingDeg: number,
): number {
  if (windKph === null || fromDeg === null) return 0;
  return (windKph / 3.6) * Math.cos(((fromDeg - headingDeg) * Math.PI) / 180);
}

export interface WeatherAt {
  atM: number;
  tempC: number | null;
  precipMm: number | null;
  precipProbPct: number | null;
  windKph: number | null;
  gustKph: number | null;
  visibilityM: number | null;
}

export type AlertKind = 'gust' | 'rain' | 'ice' | 'heat' | 'fog';

interface Hazard {
  value: (w: WeatherAt) => number | null;
  isAlert: (value: number) => boolean;
  /** true: a lower value is worse */
  lowIsWorse?: boolean;
  risk: Curve;
  /** most points this can take from the ride score */
  points: number;
}

const HAZARDS: Record<AlertKind, Hazard> = {
  gust: {
    value: (w) => w.gustKph,
    isAlert: (v) => v >= 50,
    risk: [
      [35, 0],
      [50, 0.5],
      [75, 1],
    ],
    points: 35,
  },
  rain: {
    value: (w) => w.precipProbPct,
    isAlert: (v) => v >= 60,
    risk: [
      [30, 0],
      [60, 0.5],
      [90, 0.9],
      [100, 1],
    ],
    points: 30,
  },
  ice: {
    value: (w) => w.tempC,
    isAlert: (v) => v <= 3,
    lowIsWorse: true,
    risk: [
      [-5, 1],
      [3, 0.6],
      [8, 0],
    ],
    points: 30,
  },
  heat: {
    value: (w) => w.tempC,
    isAlert: (v) => v >= 40,
    risk: [
      [36, 0],
      [40, 0.5],
      [46, 1],
    ],
    points: 25,
  },
  fog: {
    value: (w) => w.visibilityM,
    isAlert: (v) => v < 1000,
    lowIsWorse: true,
    risk: [
      [200, 1],
      [1000, 0.5],
      [3000, 0],
    ],
    points: 25,
  },
};
const KINDS = Object.keys(HAZARDS) as AlertKind[];

function riskOf(kind: AlertKind, w: WeatherAt): number | null {
  const v = HAZARDS[kind].value(w);
  return v === null ? null : onCurve(HAZARDS[kind].risk, v);
}

export interface WeatherAlert {
  kind: AlertKind;
  fromM: number;
  toM: number;
  /** strongest gust (km/h), highest chance (%), lowest/highest °C, shortest sight (m) */
  worst: number;
}

/** Neighbouring points over the same threshold become one stretch. */
export function weatherAlerts(points: readonly WeatherAt[]): WeatherAlert[] {
  const alerts: WeatherAlert[] = [];
  for (const kind of KINDS) {
    const h = HAZARDS[kind];
    let open: WeatherAlert | null = null;
    for (const p of points) {
      const v = h.value(p);
      if (v === null || !h.isAlert(v)) {
        open = null;
      } else if (open) {
        open.toM = p.atM;
        open.worst = h.lowIsWorse ? Math.min(open.worst, v) : Math.max(open.worst, v);
      } else {
        open = { kind, fromM: p.atM, toM: p.atM, worst: v };
        alerts.push(open);
      }
    }
  }
  return alerts.sort((a, b) => a.fromM - b.fromM);
}

/** 0–1, the worst single hazard; null when nothing is known. */
export function weatherRisk(w: WeatherAt): number | null {
  const known = KINDS.map((k) => riskOf(k, w)).filter((r) => r !== null);
  return known.length > 0 ? Math.max(...known) : null;
}

/** Up to three points with the highest risk, worst first. */
export function worstSegments(points: readonly WeatherAt[]): WeatherAt[] {
  return points
    .map((p) => ({ p, risk: weatherRisk(p) ?? 0 }))
    .filter((x) => x.risk > 0)
    .sort((a, b) => b.risk - a.risk)
    .slice(0, 3)
    .map((x) => x.p);
}

export interface RideScore {
  /** 0–100 */
  score: number;
  /** what cost points, largest first; they add up to 100 − score */
  reasons: { kind: AlertKind; points: number }[];
  /** share of points with any forecast */
  knownShare: number;
}

/** Rule based: each hazard costs points by its worst moment. null without any forecast. */
export function rideScore(points: readonly WeatherAt[]): RideScore | null {
  const known = points.filter((p) => weatherRisk(p) !== null);
  if (known.length === 0) return null;
  let score = 100;
  const reasons = KINDS.map((kind) => ({
    kind,
    points: Math.round(HAZARDS[kind].points * Math.max(...known.map((p) => riskOf(kind, p) ?? 0))),
  }))
    .sort((a, b) => b.points - a.points)
    .map((r) => {
      const taken = Math.min(r.points, score);
      score -= taken;
      return { ...r, points: taken };
    })
    .filter((r) => r.points > 0);
  return { score, reasons, knownShare: known.length / points.length };
}
