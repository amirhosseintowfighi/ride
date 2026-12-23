import { distanceAbove, EPS_L, valueAt } from './fuel';

export interface StationOnRoute {
  id: string;
  /** where the route passes it */
  atM: number;
  /** extra distance of the visit, there and back */
  detourM: number;
}

export interface FuelStop extends StationOnRoute {
  arrivalL: number;
  /** litres to a full tank */
  fillL: number;
}

export interface FuelStopPlan {
  feasible: boolean;
  problem: 'no_station_in_reach' | 'start_below_reserve' | null;
  /** when not feasible: the stops that get the rider furthest */
  stops: FuelStop[];
  /** litres at the destination; null when not feasible */
  endL: number | null;
  /** when not feasible: where the reserve starts / the tank is empty after those stops */
  reserveAtM: number | null;
  emptyAtM: number | null;
}

/**
 * Fewest stops, then least detour, always filling up, never planning below the reserve on the high
 * consumption curve. Shortest path over the stations rather than PLAN's "farthest reachable"
 * greedy, which picks wrong when a far station has a long detour.
 */
export function planFuelStops(o: {
  distM: readonly number[];
  cumHighL: readonly number[];
  stations: readonly StationOnRoute[];
  tankL: number;
  startL: number;
  reserveL: number;
}): FuelStopPlan {
  const { distM, cumHighL, tankL, startL, reserveL } = o;
  const totalL = cumHighL.at(-1) ?? 0;
  const totalM = distM.at(-1) ?? 0;
  const litresPerM = totalM > 0 ? totalL / totalM : 0;

  interface Node {
    station: StationOnRoute | null;
    /** litres the route has used up to here */
    cum: number;
    /** litres from the route to the pump, and the same back */
    side: number;
    /** litres in the tank when leaving the route point */
    fuel: number;
    stops: number;
    detour: number;
    prev: Node | null;
    arrivalL: number;
  }
  const start: Node = {
    station: null,
    cum: 0,
    side: 0,
    fuel: startL,
    stops: 0,
    detour: 0,
    prev: null,
    arrivalL: startL,
  };
  const reached: Node[] = [start];
  const better = (a: Node, b: Node | null) =>
    !b || a.stops < b.stops || (a.stops === b.stops && a.detour < b.detour);

  if (startL >= reserveL - EPS_L) {
    for (const station of [...o.stations].sort((a, b) => a.atM - b.atM)) {
      const cum = valueAt(distM, cumHighL, station.atM);
      const side = (station.detourM / 2) * litresPerM;
      if (tankL - side < reserveL) continue; // the way back alone would need the reserve
      let best: Node | null = null;
      for (const from of reached) {
        const arrivalL = from.fuel - (cum - from.cum) - side;
        if (arrivalL < reserveL - EPS_L) continue;
        const node: Node = {
          station,
          cum,
          side,
          arrivalL,
          fuel: tankL - side,
          stops: from.stops + 1,
          detour: from.detour + station.detourM,
          prev: from,
        };
        if (better(node, best)) best = node;
      }
      if (best) reached.push(best);
    }
  }

  const path = (node: Node): FuelStop[] =>
    node.prev
      ? [
          ...path(node.prev),
          { ...node.station!, arrivalL: node.arrivalL, fillL: tankL - node.arrivalL },
        ]
      : [];

  let last: Node | null = null;
  for (const n of reached)
    if (n.fuel - (totalL - n.cum) >= reserveL - EPS_L && better(n, last)) last = n;
  if (last)
    return {
      feasible: true,
      problem: null,
      stops: path(last),
      endL: last.fuel - (totalL - last.cum),
      reserveAtM: null,
      emptyAtM: null,
    };

  // not possible: show the plan that gets furthest before the reserve
  const furthest = reached.reduce((a, b) => (b.cum + b.fuel > a.cum + a.fuel + EPS_L ? b : a));
  const levelAt = (litresLeft: number) => {
    const level = furthest.cum + furthest.fuel - litresLeft;
    return level < 0 ? 0 : distanceAbove(distM, cumHighL, level);
  };
  return {
    feasible: false,
    problem: startL < reserveL - EPS_L ? 'start_below_reserve' : 'no_station_in_reach',
    stops: path(furthest),
    endL: null,
    reserveAtM: levelAt(reserveL),
    emptyAtM: levelAt(0),
  };
}
