import { bearingDeg, haversineM, headingDelta } from '@ride/geo';
import type { Fix } from './route';

export type Reading = Fix;

/** enough ground for a direction that is not just GPS noise */
const BASE_M = 10;
const WINDOW_MS = 6000;

/**
 * Some phones (and emulators) leave speed or heading out, or say exactly 0 for "unknown". Then the
 * ground covered in the last seconds decides.
 */
export class Motion {
  private recent: Reading[] = [];

  add(r: Reading): Fix {
    this.recent = this.recent.filter((p) => r.t - p.t <= WINDOW_MS && p.t < r.t);
    // the nearest earlier place that is far enough away, else the oldest
    const from =
      [...this.recent].reverse().find((p) => haversineM(p, r) >= BASE_M) ?? this.recent[0];
    const before = this.recent.at(-1);
    this.recent.push(r);
    if (!from || !before) return r;
    const movedM = haversineM(from, r);
    const own = {
      speedMps: movedM >= BASE_M ? movedM / ((r.t - from.t) / 1000) : 0,
      headingDeg: movedM >= BASE_M ? bearingDeg(from, r) : null,
    };
    return {
      ...r,
      // a real 0: the ground stopped passing by
      speedMps:
        r.speedMps || (r.speedMps === 0 && haversineM(before, r) < 3) ? r.speedMps : own.speedMps,
      headingDeg:
        r.headingDeg === null ||
        (r.headingDeg === 0 &&
          own.headingDeg !== null &&
          Math.abs(headingDelta(0, own.headingDeg)) > 45)
          ? own.headingDeg
          : r.headingDeg,
    };
  }
}
