import type { Reading } from '@ride/nav';
import type { Positions } from '../nav/positions';

/** worse than this and the hazard would sit on another road */
const GOOD_M = 100;
const isGood = (r: Reading) => r.accuracyM === null || r.accuracyM <= GOOD_M;

/** Calls back with every usable fix; returns «stop». */
export const watchGood = (positions: Positions, cb: (r: Reading) => void) =>
  positions.watch((r) => isGood(r) && cb(r));

/** The next usable fix, or null: not allowed, or none in time. */
export async function firstFix(positions: Positions, waitMs = 15_000): Promise<Reading | null> {
  if (!(await positions.allow())) return null;
  return new Promise((resolve) => {
    let stop: (() => void) | null = null;
    let done = false;
    const end = (r: Reading | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stop?.();
      resolve(r);
    };
    const timer = setTimeout(() => end(null), waitMs);
    stop = watchGood(positions, end);
    if (done) stop(); // the first fix came before `stop` was known
  });
}
