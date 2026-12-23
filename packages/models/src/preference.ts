export interface Alternative {
  id: string;
  /** from our speed profile */
  durationS: number;
  curvatureDegPerKm: number;
  /** shares of the known part of the route; null when nothing is known */
  unpavedShare: number | null;
  trunkShare: number | null;
  /** share of the route with road data */
  knownShare: number;
  /** a stretch of آزادراه or another road closed to motorcycles */
  hasMotorway: boolean;
}

export interface RoutePreferences {
  preferCurvy: boolean;
  preferUnpaved: boolean;
  avoidUnpaved: boolean;
  /** بزرگراه */
  avoidTrunk: boolean;
}

/** Below this the shares say too little about the route to rank by them. */
export const MIN_KNOWN_SHARE = 0.8;

export interface Ranking {
  order: string[];
  /** not legal for motorcycles */
  dropped: string[];
  /** no_road_data: the app shows «ترجیح اعمال نشد» */
  applied: 'yes' | 'partly' | 'no_road_data' | 'not_needed';
}

/** Orders alternatives by riding time, corrected for what the rider asked for. */
export function rankAlternatives(all: readonly Alternative[], want: RoutePreferences): Ranking {
  const legal = all.filter((a) => !a.hasMotorway);
  const wantsRoadData = want.preferUnpaved || want.avoidUnpaved || want.avoidTrunk;
  const known = legal.every((a) => a.knownShare >= MIN_KNOWN_SHARE);

  const cost = (a: Alternative) => {
    let c = a.durationS;
    if (want.preferCurvy) c *= 1 - 0.35 * Math.min(1, a.curvatureDegPerKm / 400);
    if (known) {
      if (want.avoidUnpaved) c *= 1 + 2 * (a.unpavedShare ?? 0);
      if (want.preferUnpaved) c *= 1 - 0.3 * (a.unpavedShare ?? 0);
      if (want.avoidTrunk) c *= 1 + (a.trunkShare ?? 0);
    }
    return c;
  };
  return {
    order: [...legal].sort((a, b) => cost(a) - cost(b)).map((a) => a.id),
    dropped: all.filter((a) => a.hasMotorway).map((a) => a.id),
    applied:
      wantsRoadData && !known
        ? want.preferCurvy
          ? 'partly'
          : 'no_road_data'
        : wantsRoadData || want.preferCurvy
          ? 'yes'
          : 'not_needed',
  };
}
