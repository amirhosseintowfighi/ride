/** In g. Potholes and curbs mostly stay below; many phones can't measure more than 4 or 8. */
const HIT_G = 3.5;
/** the bike was really riding shortly before, else it is a dropped phone */
const RIDING_MPS = 5.5;
const BEFORE_MS = 10_000;
/** sliding and rolling end within the first seconds; then nothing may move until the alarm */
const SETTLE_MS = 5_000;
const ALARM_MS = 15_000;
const STILL_MPS = 1;
const STILL_G = 0.3;

/**
 * A hard hit at riding speed after which nothing moves (PLAN M5). The limits are engineering
 * guesses: nobody has tried them on a road yet, so it can miss a crash and it can be wrong.
 */
export class CrashDetector {
  private speeds: { t: number; mps: number }[] = [];
  private hitAt: number | null = null;
  private samples = 0;
  private restless = 0;

  speed(t: number, mps: number): void {
    this.speeds = [...this.speeds.filter((s) => t - s.t <= ALARM_MS + BEFORE_MS), { t, mps }];
    if (this.hitAt !== null && t - this.hitAt > SETTLE_MS && mps > STILL_MPS) this.hitAt = null;
  }

  /** `g`: size of the acceleration, 1 at rest. true = alarm, once per crash */
  motion(t: number, g: number): boolean {
    if (this.hitAt === null) {
      const riding = this.speeds.some((s) => t - s.t <= BEFORE_MS && s.mps >= RIDING_MPS);
      if (g >= HIT_G && riding) {
        this.hitAt = t;
        this.samples = 0;
        this.restless = 0;
      }
      return false;
    }
    const since = t - this.hitAt;
    if (since > SETTLE_MS) {
      this.samples++;
      if (Math.abs(g - 1) > STILL_G) this.restless++;
    }
    if (since < ALARM_MS) return false;
    const settled = this.hitAt + SETTLE_MS;
    this.hitAt = null;
    const fixes = this.speeds.some((s) => s.t > settled); // all still, or speed() had cancelled
    this.speeds = [];
    return fixes || this.restless < this.samples * 0.1;
  }
}
