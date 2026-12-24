import { segmentFuelL, type FuelBike, type Load } from './fuel';

export interface FillUp {
  at: Date;
  odometerKm: number;
  liters: number;
  fullTank: boolean;
}

export interface Calibration {
  factor: number;
  /** accepted full-to-full intervals and their distance */
  n: number;
  km: number;
  /** standard deviation of the interval factors; null below two intervals */
  spread: number | null;
  /** false: the app shows «کالیبره نشده» */
  calibrated: boolean;
  rejected: { at: Date; reason: 'odometer' | 'implausible' }[];
}

export const isCalibrated = (n: number, km: number) => n >= 2 && km >= 300;

/** Outside this range a fill-up is a typing mistake far more often than a real bike. */
const MIN_K = 0.6;
const MAX_K = 1.6;

/**
 * Personal factor from full-to-full fill-ups. `predictL` is the uncalibrated model for the
 * kilometres between two odometer readings. Pulled towards 1 while there is little data.
 */
export function calibrate(
  fills: readonly FillUp[],
  predictL: (fromKm: number, toKm: number) => number,
): Calibration {
  const ks: number[] = [];
  const rejected: Calibration['rejected'] = [];
  let km = 0;
  let since: number | null = null; // odometer at the last full tank
  let liters = 0;
  for (const f of [...fills].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    liters += f.liters;
    if (!f.fullTank) continue;
    if (since !== null) {
      const k = f.odometerKm > since ? liters / predictL(since, f.odometerKm) : null;
      if (k === null) rejected.push({ at: f.at, reason: 'odometer' });
      else if (!(k >= MIN_K && k <= MAX_K)) rejected.push({ at: f.at, reason: 'implausible' });
      else {
        ks.push(k);
        km += f.odometerKm - since;
      }
    }
    since = f.odometerKm;
    liters = 0;
  }
  const n = ks.length;
  const sum = ks.reduce((a, b) => a + b, 0);
  const mean = n > 0 ? sum / n : 1;
  return {
    factor: (sum + 2) / (n + 2),
    n,
    km,
    spread: n >= 2 ? Math.sqrt(ks.reduce((s, k) => s + (k - mean) ** 2, 0) / (n - 1)) : null,
    calibrated: isCalibrated(n, km),
    rejected,
  };
}

/** One kilometre of everyday riding, for the part of an interval that wasn't recorded: 45 % main
 * road, 30 % slower road, 25 % town with a full stop every 500 m. An estimate, like the bike data. */
export function mixedLitresPerKm(bike: FuelBike, load: Load): number {
  const road = {
    gradePct: 0,
    altitudeM: 1000,
    tempC: 15,
    headwindMs: 0,
    surface: 'paved',
  } as const;
  const steady = (lengthM: number, kph: number) =>
    segmentFuelL(bike, load, { ...road, lengthM, v0: kph / 3.6, v1: kph / 3.6 });
  const town = (v0: number, v1: number) =>
    segmentFuelL(bike, load, { ...road, lengthM: 125, v0: v0 / 3.6, v1: v1 / 3.6 });
  return steady(450, 90) + steady(300, 65) + town(0, 45) + town(45, 0);
}

export interface LoggedFill extends FillUp {
  /** what the phone recorded since the fill-up before: distance, and litres by the plain model */
  recordedKm: number;
  recordedL: number;
}

/** Litres the plain model expects between two odometer readings: recorded rides, the rest mixed. */
export function predictInterval(
  fills: readonly LoggedFill[],
  litresPerKm: number,
): (fromKm: number, toKm: number) => number {
  return (fromKm, toKm) => {
    const inside = fills.filter((f) => f.odometerKm > fromKm && f.odometerKm <= toKm);
    const km = inside.reduce((sum, f) => sum + f.recordedKm, 0);
    const litres = inside.reduce((sum, f) => sum + f.recordedL, 0);
    const total = toKm - fromKm;
    // GPS and odometer never agree exactly: more recorded than ridden is scaled down
    return km > total ? litres * (total / km) : litres + (total - km) * litresPerKm;
  };
}
