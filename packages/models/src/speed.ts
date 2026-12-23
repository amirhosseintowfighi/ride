/** Same names as OSM; `unknown` is a valid answer. */
export type RoadClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'unclassified'
  | 'residential'
  | 'track'
  | 'unknown';

export interface RoadStep {
  lengthM: number;
  highway: RoadClass;
  surface: 'paved' | 'unpaved' | 'unknown';
  /** bend radius, Infinity where straight */
  radiusM: number;
}

/** Usual riding speed in free traffic, km/h. Heuristics, not speed limits. */
const CLASS_KPH: Record<RoadClass, number> = {
  motorway: 100,
  trunk: 90,
  primary: 80,
  secondary: 70,
  tertiary: 60,
  unclassified: 50,
  residential: 35,
  track: 30,
  unknown: 65,
};
const UNPAVED_KPH = 40;
const LATERAL = 2.5; // m/s², a relaxed lean of ~14°
const ACCEL = 1.5;
const BRAKE = 2;

/**
 * Speed at every joint between steps (steps.length + 1 values) and the time to get there.
 * Standing start and stop; a fuel stop or a rest is not included.
 */
export function speedProfile(
  steps: readonly RoadStep[],
  cruiseKph: number,
): { v: number[]; etaS: number[] } {
  if (steps.length === 0) return { v: [0], etaS: [0] };
  const limit = steps.map((s) =>
    Math.min(
      (s.surface === 'unpaved'
        ? Math.min(UNPAVED_KPH, CLASS_KPH[s.highway])
        : CLASS_KPH[s.highway]) / 3.6,
      cruiseKph / 3.6,
      Math.sqrt(LATERAL * s.radiusM),
    ),
  );
  const v = Array.from({ length: steps.length + 1 }, (_, i) =>
    Math.min(limit[i - 1] ?? Infinity, limit[i] ?? Infinity),
  );
  v[0] = 0;
  // a single step has to keep some speed at its end, or it would never arrive
  if (steps.length > 1) v[steps.length] = 0;
  steps.forEach((s, i) => {
    v[i + 1] = Math.min(v[i + 1]!, Math.sqrt(v[i]! ** 2 + 2 * ACCEL * s.lengthM));
  });
  for (let i = steps.length - 1; i > 0; i--)
    v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * BRAKE * steps[i]!.lengthM));

  const etaS = [0];
  steps.forEach((s, i) => etaS.push(etaS[i]! + (2 * s.lengthM) / (v[i]! + v[i + 1]!)));
  return { v, etaS };
}
