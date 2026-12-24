import type { Hazard } from '@ride/shared';
import type { Reading } from '@ride/nav';

export const HAZARD_ID = '00000000-0000-4000-8000-00000000d001';
export const fakeHazard = (over: Partial<Hazard> = {}): Hazard => ({
  id: HAZARD_ID,
  type: 'oil',
  lat: 37.15,
  lon: 49.15,
  headingDeg: null,
  reportedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  confirms: 2,
  denies: 0,
  mine: false,
  myVote: null,
  audioUrl: null,
  ...over,
});
/** a rider standing still at one place, with a good GPS */
export const standing = (over: Partial<Reading> = {}) => ({
  allow: async () => true,
  watch: (cb: (r: Reading) => void) => {
    cb({
      lat: 37.151,
      lon: 49.15,
      t: Date.now(),
      speedMps: 0,
      headingDeg: 90,
      accuracyM: 6,
      ...over,
    });
    return () => {};
  },
});
