import { onCurve, type Curve } from './curve';

/**
 * Difficulty 1–10 (PLAN §5). An explicit heuristic: eight sub-scores in 0–1, weighted, plus a share
 * of the largest one so a single brutal feature isn't averaged away.
 */
export interface DifficultyInput {
  distanceKm: number;
  elevationGainM: number | null;
  /** steepest average over at least 500 m */
  maxGradePct: number | null;
  curvatureDegPerKm: number;
  /** 0–1; null where the surface isn't known */
  unpavedShare: number | null;
  maxAltitudeM: number | null;
  /** farthest point of the route from fuel, medical help or a settlement */
  remotenessKm: number | null;
  /** 1–12, Gregorian; null for a route without a date, then the season is unknown */
  month: number | null;
  /** 0–1 from the forecast (weatherRisk); null without one */
  weatherRisk: number | null;
}

export type DifficultyKey =
  | 'distance'
  | 'elevation'
  | 'grade'
  | 'curvature'
  | 'unpaved'
  | 'altitude'
  | 'remoteness'
  | 'season';

export const DIFFICULTY_WEIGHTS: Record<DifficultyKey, number> = {
  distance: 0.12,
  elevation: 0.12,
  grade: 0.12,
  curvature: 0.16,
  unpaved: 0.22,
  altitude: 0.06,
  remoteness: 0.1,
  season: 0.1,
};
const MAX_TERM = 0.15;

/** season has no curve: see seasonRisk */
export const DIFFICULTY_CURVES: Record<Exclude<DifficultyKey, 'season'>, Curve> = {
  distance: [
    [0, 0],
    [100, 0.15],
    [200, 0.35],
    [350, 0.7],
    [500, 1],
  ],
  elevation: [
    [0, 0],
    [500, 0.1],
    [1500, 0.35],
    [3000, 0.7],
    [5000, 1],
  ],
  grade: [
    [2, 0],
    [6, 0.25],
    [9, 0.55],
    [12, 0.8],
    [15, 1],
  ],
  curvature: [
    [30, 0],
    [100, 0.2],
    [250, 0.55],
    [400, 0.8],
    [600, 1],
  ],
  unpaved: [
    [0, 0],
    [0.05, 0.1],
    [0.2, 0.35],
    [0.5, 0.7],
    [1, 1],
  ],
  altitude: [
    [1500, 0],
    [2500, 0.5],
    [3300, 1],
  ],
  remoteness: [
    [10, 0],
    [25, 0.3],
    [50, 0.75],
    [80, 1],
  ],
};

/** How wintry a month is in Iran's mountains, January first, and how hot in the lowlands. */
const WINTER = [1, 1, 0.8, 0.5, 0.2, 0.05, 0.05, 0.05, 0.1, 0.25, 0.6, 0.9];
const SUMMER = [0, 0, 0, 0, 0, 0.7, 1, 1, 0.4, 0, 0, 0];
const SNOW_BY_ALTITUDE: Curve = [
  [0, 0.15],
  [1000, 0.3],
  [2000, 0.8],
  [2500, 1],
];
const HEAT_BY_ALTITUDE: Curve = [
  [0, 0.4],
  [500, 0.35],
  [1000, 0.15],
  [1500, 0],
];

/** 0–1 from the calendar alone, for the highest point of the route */
export function seasonRisk(month: number, maxAltitudeM: number): number {
  return Math.max(
    WINTER[month - 1]! * onCurve(SNOW_BY_ALTITUDE, maxAltitudeM),
    SUMMER[month - 1]! * onCurve(HEAT_BY_ALTITUDE, maxAltitudeM),
  );
}

export interface DifficultyFactor {
  key: DifficultyKey;
  value: number | null;
  /** 0–1; null = unknown and left out */
  sub: number | null;
  weight: number;
}

export interface Difficulty {
  /** 1–10 in halves */
  score: number;
  raw: number;
  breakdown: DifficultyFactor[];
  /** factors without data; the rest of the weights are scaled up, so unknown never means easy */
  unknown: DifficultyKey[];
}

export function difficulty(input: DifficultyInput): Difficulty {
  const season =
    input.maxAltitudeM === null || input.month === null
      ? null
      : seasonRisk(input.month, input.maxAltitudeM);
  const risks = [season, input.weatherRisk].filter((r) => r !== null);
  const seasonValue = risks.length > 0 ? Math.max(...risks) : null;

  const values: Record<DifficultyKey, number | null> = {
    distance: input.distanceKm,
    elevation: input.elevationGainM,
    grade: input.maxGradePct,
    curvature: input.curvatureDegPerKm,
    unpaved: input.unpavedShare,
    altitude: input.maxAltitudeM,
    remoteness: input.remotenessKm,
    season: seasonValue,
  };
  const keys = Object.keys(DIFFICULTY_WEIGHTS) as DifficultyKey[];
  const breakdown = keys.map((key): DifficultyFactor => {
    const value = values[key];
    const sub =
      value === null ? null : key === 'season' ? value : onCurve(DIFFICULTY_CURVES[key], value);
    return { key, value, sub, weight: DIFFICULTY_WEIGHTS[key] };
  });

  let sum = 0;
  let weight = 0;
  let max = 0;
  for (const f of breakdown) {
    if (f.sub === null) continue;
    sum += f.weight * f.sub;
    weight += f.weight;
    max = Math.max(max, f.sub);
  }
  const raw = 1 + 9 * Math.min(1, sum / weight + MAX_TERM * max);
  return {
    score: Math.round(raw * 2) / 2,
    raw,
    breakdown,
    unknown: breakdown.filter((f) => f.sub === null).map((f) => f.key),
  };
}
