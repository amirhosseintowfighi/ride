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
    calibrated: n >= 2 && km >= 300,
    rejected,
  };
}
