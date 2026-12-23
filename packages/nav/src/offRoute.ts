import { headingDelta } from '@ride/geo';
import { HEADING_MIN_MPS, type Fix, type Snap } from './route';

/** PLAN M4: more than 40 m away for more than 5 s. Coming back needs to be clearly closer. */
export const OFF_M = 40;
export const OFF_AFTER_MS = 5000;
export const ON_M = 25;
export const ON_AFTER_MS = 2000;
/** riding against the route on its own road */
export const WRONG_WAY_DEG = 120;
export const WRONG_WAY_AFTER_MS = 10_000;
/** a fix this vague proves nothing */
export const MAX_ACCURACY_M = 50;
/** a parked phone's position wanders */
const STANDING_MPS = 1.5;

export type RouteStatus = 'on' | 'away' | 'wrong_way';

/** Decides when the rider has left the route and when they are back, without flickering. */
export class OffRouteDetector {
  status: RouteStatus = 'on';
  private awaySince: number | null = null;
  private wrongSince: number | null = null;
  private backSince: number | null = null;

  update(fix: Fix, at: Snap): RouteStatus {
    const accuracy = fix.accuracyM ?? 10;
    if (accuracy > MAX_ACCURACY_M) return this.status;
    const speed = fix.speedMps;
    const against =
      speed !== null &&
      speed >= HEADING_MIN_MPS &&
      fix.headingDeg !== null &&
      Math.abs(headingDelta(fix.headingDeg, at.bearingDeg)) > WRONG_WAY_DEG;

    if (this.status === 'on') {
      if (speed !== null && speed < STANDING_MPS) {
        this.awaySince = this.wrongSince = null;
        return this.status;
      }
      // an ordinary fix is good to ~10 m; a worse one has to be further out to count
      const away = at.offM > OFF_M + Math.max(0, accuracy - 10);
      this.awaySince = away ? (this.awaySince ?? fix.t) : null;
      this.wrongSince = against && !away ? (this.wrongSince ?? fix.t) : null;
      if (this.awaySince !== null && fix.t - this.awaySince > OFF_AFTER_MS) this.set('away');
      else if (this.wrongSince !== null && fix.t - this.wrongSince > WRONG_WAY_AFTER_MS)
        this.set('wrong_way');
      return this.status;
    }
    const back = at.offM <= ON_M && !against;
    this.backSince = back ? (this.backSince ?? fix.t) : null;
    if (this.backSince !== null && fix.t - this.backSince >= ON_AFTER_MS) this.set('on');
    return this.status;
  }

  private set(status: RouteStatus) {
    this.status = status;
    this.awaySince = this.wrongSince = this.backSince = null;
  }
}
