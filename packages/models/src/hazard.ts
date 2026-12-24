/** Hours until a hazard that nobody confirms leaves the map. Engineering guesses, not measured. */
export const HAZARD_TTL_H = {
  animals: 2,
  checkpoint: 2,
  oil: 12,
  closure: 24,
  gravel: 72,
  construction: 168,
} as const;
export type HazardKind = keyof typeof HAZARD_TTL_H;

export interface HazardVoteAt {
  at: number;
  /** 1: still there, -1: gone */
  vote: 1 | -1;
}

/** When a hazard leaves the map (epoch ms), from its report and all its votes. */
export function hazardExpiry(
  kind: HazardKind,
  reportedAt: number,
  votes: readonly HazardVoteAt[],
): number {
  const ttl = HAZARD_TTL_H[kind] * 3_600_000;
  let end = reportedAt + ttl;
  let seen = 0;
  let gone = 0;
  for (const v of [...votes].sort((a, b) => a.at - b.at)) {
    if (v.vote === 1) {
      seen++;
      end = Math.max(end, v.at + ttl);
    } else {
      gone++;
      end = gone >= 2 && gone > seen ? Math.min(end, v.at) : Math.min(end, v.at + (end - v.at) / 2);
    }
  }
  return end;
}
