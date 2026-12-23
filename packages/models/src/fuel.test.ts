import { describe, expect, it } from 'vitest';
import {
  calibrate,
  fuelRange,
  planFuelStops,
  predictFuel,
  segmentFuelL,
  type FillUp,
  type FuelBike,
  type FuelSegment,
  type Load,
  type StationOnRoute,
} from './index';

// the catalogue values of two seeded bikes (apps/api/src/seed/motorcycles.ts)
const GS: FuelBike = {
  massKg: 249,
  massIncludesFuel: true,
  tankL: 20,
  reserveFraction: 0.15,
  cdA: 0.7,
  crrAsphalt: 0.02,
  crrUnpaved: 0.045,
  etaEngine: 0.24,
  etaDrivetrain: 0.88,
  auxPowerW: 200,
  idleLph: 0.8,
};
const SMALL: FuelBike = {
  ...GS,
  massKg: 150,
  tankL: 8,
  cdA: 0.5,
  etaEngine: 0.22,
  etaDrivetrain: 0.9,
  idleLph: 0.4,
};
const RIDER: Load = { riderKg: 80, luggageKg: 0, passengerKg: 0 };

const kmh = (v: number) => v / 3.6;
const flat = (speedKph: number, over: Partial<FuelSegment> = {}): FuelSegment => ({
  lengthM: 100,
  v0: kmh(speedKph),
  v1: kmh(speedKph),
  gradePct: 0,
  altitudeM: 1000,
  tempC: 15,
  headwindMs: 0,
  surface: 'paved',
  ...over,
});
const road = (km: number, seg: FuelSegment): FuelSegment[] =>
  Array.from({ length: (km * 1000) / seg.lengthM }, () => seg);
const per100 = (seg: FuelSegment, bike = GS, load = RIDER) =>
  (segmentFuelL(bike, load, seg) / seg.lengthM) * 100_000;

describe('one segment: physics', () => {
  it('matches the formula worked out by hand', () => {
    // 90 km/h, flat, sea level at 15 °C: ρ = 101325/(287.05·288.15) = 1.2250
    // drag ½·1.225·0.7·25² = 267.97 N; rolling 0.02·329·9.80665 = 64.53 N; P = 332.5·25 = 8312 W
    // engine (8312/0.88 + 200)/(0.24·32e6) = 1.2560e-3 L/s; 100 m takes 4 s → 5.024e-3 L
    expect(segmentFuelL(GS, RIDER, flat(90, { altitudeM: 0 }))).toBeCloseTo(5.024e-3, 5);
  });

  it('a 10 % climb by hand', () => {
    // 10 m/s: drag 42.88 N, rolling 64.21 N, slope 329·9.80665·sin(atan 0.1) = 321.04 N
    // (428.1·10/0.88 + 200)/7.68e6 · 10 s = 6.595e-3 L
    expect(segmentFuelL(GS, RIDER, flat(36, { altitudeM: 0, gradePct: 10 }))).toBeCloseTo(
      6.595e-3,
      5,
    );
  });

  it('speeding up from 8 to 12 m/s by hand', () => {
    // a = (144 − 64)/200 = 0.4 m/s² → 131.6 N on top of 64.53 + 42.88 N → 3.797e-3 L
    const seg = flat(36, { altitudeM: 0, v0: 8, v1: 12 });
    expect(segmentFuelL(GS, RIDER, seg)).toBeCloseTo(3.797e-3, 5);
  });

  it('an unknown surface counts as asphalt', () => {
    expect(per100(flat(50, { surface: 'unknown' }))).toBe(per100(flat(50)));
  });

  it.each([
    ['GS at 60', GS, 60, 2.2, 4],
    ['GS at 90', GS, 90, 4, 5.8],
    ['GS at 120', GS, 120, 6, 9],
    ['small at 60', SMALL, 60, 1.3, 3],
    ['small at 90', SMALL, 90, 2.8, 5],
  ])('flat road, %s km/h is a believable l/100 km', (_, bike, speed, lo, hi) => {
    const l = per100(flat(speed), bike);
    expect(l).toBeGreaterThan(lo);
    expect(l).toBeLessThan(hi);
  });

  const more: [string, () => [number, number]][] = [
    ['a passenger', () => [per100(flat(80)), per100(flat(80), GS, { ...RIDER, passengerKg: 70 })]],
    ['luggage', () => [per100(flat(80)), per100(flat(80), GS, { ...RIDER, luggageKg: 40 })]],
    ['a heavier rider', () => [per100(flat(80)), per100(flat(80), GS, { ...RIDER, riderKg: 110 })]],
    ['head wind', () => [per100(flat(80)), per100(flat(80, { headwindMs: 8 }))]],
    ['a climb', () => [per100(flat(80)), per100(flat(80, { gradePct: 5 }))]],
    [
      'a steeper climb',
      () => [per100(flat(80, { gradePct: 5 })), per100(flat(80, { gradePct: 9 }))],
    ],
    ['more speed', () => [per100(flat(80)), per100(flat(110))]],
    ['gravel', () => [per100(flat(50)), per100(flat(50, { surface: 'unpaved' }))]],
    ['speeding up', () => [per100(flat(60)), per100(flat(60, { v0: kmh(50), v1: kmh(70) }))]],
    [
      'thicker cold air',
      () => [per100(flat(100, { tempC: 35 })), per100(flat(100, { tempC: -5 }))],
    ],
    [
      'lower altitude',
      () => [per100(flat(100, { altitudeM: 2500 })), per100(flat(100, { altitudeM: 0 }))],
    ],
    [
      'a less efficient engine',
      () => [per100(flat(80)), per100(flat(80), { ...GS, etaEngine: 0.2 })],
    ],
    ['more frontal area', () => [per100(flat(80)), per100(flat(80), { ...GS, cdA: 0.85 })]],
  ];
  it.each(more)('%s costs more fuel', (_, pair) => {
    const [less, moreFuel] = pair();
    expect(moreFuel).toBeGreaterThan(less);
  });

  it('a tail wind saves fuel, down to the idle floor', () => {
    expect(per100(flat(80, { headwindMs: -6 }))).toBeLessThan(per100(flat(80)));
  });

  it('downhill never gives fuel back: at least idle consumption', () => {
    const seg = flat(60, { gradePct: -10 });
    expect(segmentFuelL(GS, RIDER, seg)).toBeCloseTo((GS.idleLph * (100 / kmh(60))) / 3600, 8);
  });

  it('braking wastes what speeding up cost', () => {
    const up = flat(0, { v0: kmh(40), v1: kmh(80) });
    const down = flat(0, { v0: kmh(80), v1: kmh(40) });
    const steady = flat(60);
    const pair = segmentFuelL(GS, RIDER, up) + segmentFuelL(GS, RIDER, down);
    expect(pair).toBeGreaterThan(2 * segmentFuelL(GS, RIDER, steady));
  });

  it('climbing and coming back down costs more than the flat road', () => {
    const hill =
      segmentFuelL(GS, RIDER, flat(70, { gradePct: 8 })) +
      segmentFuelL(GS, RIDER, flat(70, { gradePct: -8 }));
    expect(hill).toBeGreaterThan(2 * segmentFuelL(GS, RIDER, flat(70)));
  });

  it('fuel does not depend on how finely the road is cut', () => {
    const whole = segmentFuelL(GS, RIDER, flat(80, { lengthM: 1000, gradePct: 3 }));
    const parts = 20 * segmentFuelL(GS, RIDER, flat(80, { lengthM: 50, gradePct: 3 }));
    expect(parts).toBeCloseTo(whole, 10);
  });

  it('a dry-weight bike gets its fuel added to the mass', () => {
    const dry = { ...GS, massKg: 249 - 20 * 0.745, massIncludesFuel: false };
    expect(per100(flat(80), dry)).toBeCloseTo(per100(flat(80)), 8);
  });

  it('standing still at both ends is an input error, not infinite fuel', () => {
    expect(() => segmentFuelL(GS, RIDER, flat(0))).toThrow(RangeError);
  });
});

describe('a whole route', () => {
  const route = road(100, flat(80));

  it('gives low ≤ median ≤ high, around the plain formula', () => {
    const f = predictFuel({ bike: GS, load: RIDER, segments: route });
    expect(f.lowL).toBeLessThan(f.medianL);
    expect(f.medianL).toBeLessThan(f.highL);
    expect(f.medianL).toBeGreaterThan(per100(flat(80)) * 0.95);
    expect(f.medianL).toBeLessThan(per100(flat(80)) * 1.05);
    expect(f.distanceKm).toBeCloseTo(100);
    expect(f.per100.median).toBeCloseTo(f.medianL, 6);
  });

  it('the range is honest but still useful: 10 to 40 % wide', () => {
    const f = predictFuel({ bike: GS, load: RIDER, segments: route });
    const width = (f.highL - f.lowL) / f.medianL;
    expect(width).toBeGreaterThan(0.1);
    expect(width).toBeLessThan(0.4);
  });

  it('same input, same answer', () => {
    const run = () => predictFuel({ bike: GS, load: RIDER, segments: route });
    expect(run()).toEqual(run());
  });

  it('the seed barely moves the range', () => {
    const highs = [1, 2, 3, 4, 5].map(
      (seed) => predictFuel({ bike: GS, load: RIDER, segments: route, seed }).highL,
    );
    expect(Math.max(...highs) / Math.min(...highs)).toBeLessThan(1.05);
  });

  it('cumulative curves start at zero, never fall, and end at the totals', () => {
    const f = predictFuel({ bike: GS, load: RIDER, segments: route });
    for (const [curve, total] of [
      [f.cumMedianL, f.medianL],
      [f.cumHighL, f.highL],
    ] as const) {
      expect(curve).toHaveLength(route.length + 1);
      expect(curve[0]).toBe(0);
      expect(curve.at(-1)).toBeCloseTo(total, 9);
      expect(curve.every((c, i) => i === 0 || c >= curve[i - 1]!)).toBe(true);
    }
  });

  it('without a forecast the range is wider than with one', () => {
    const width = (windKnown: boolean) => {
      const f = predictFuel({ bike: GS, load: RIDER, segments: route, windKnown });
      return f.highL - f.lowL;
    };
    expect(width(false)).toBeGreaterThan(width(true));
  });

  it('an uncalibrated bike says so; a calibrated one scales and narrows', () => {
    const raw = predictFuel({ bike: GS, load: RIDER, segments: route });
    expect(raw.calibrated).toBe(false);
    const cal = predictFuel({
      bike: GS,
      load: RIDER,
      segments: route,
      calibration: { factor: 1.2, spread: 0.04, calibrated: true },
    });
    expect(cal.calibrated).toBe(true);
    expect(cal.medianL / raw.medianL).toBeGreaterThan(1.15);
    expect(cal.medianL / raw.medianL).toBeLessThan(1.25);
    expect((cal.highL - cal.lowL) / cal.medianL).toBeLessThan((raw.highL - raw.lowL) / raw.medianL);
  });

  it('"high" is the 90th percentile: 1.28 standard deviations', () => {
    // no air drag → the fill-up spread is the only thing that varies
    const run = (spread: number) =>
      predictFuel({
        bike: { ...GS, cdA: 0 },
        load: RIDER,
        segments: route,
        calibration: { factor: 1, spread, calibrated: true },
        samples: 4000,
      });
    const f = run(0.2);
    expect(f.highL / f.medianL).toBeGreaterThan(1.22);
    expect(f.highL / f.medianL).toBeLessThan(1.3);
    expect(f.lowL / f.medianL).toBeGreaterThan(0.7);
    expect(f.lowL / f.medianL).toBeLessThan(0.78);
  });

  it('the calibration factor is in the cumulative curves too', () => {
    const f = predictFuel({
      bike: GS,
      load: RIDER,
      segments: route,
      calibration: { factor: 1.3, spread: 0.05, calibrated: true },
    });
    expect(f.cumHighL.at(-1)).toBeCloseTo(f.highL, 9);
  });

  it('a factor from too little data still shifts the estimate but keeps the wide range', () => {
    const raw = predictFuel({ bike: GS, load: RIDER, segments: route });
    const f = predictFuel({
      bike: GS,
      load: RIDER,
      segments: route,
      calibration: { factor: 1.1, spread: null, calibrated: false },
    });
    expect(f.calibrated).toBe(false);
    expect(f.highL / raw.highL).toBeCloseTo(1.1, 6);
  });

  it('an empty route needs no fuel', () => {
    const f = predictFuel({ bike: GS, load: RIDER, segments: [] });
    expect([f.lowL, f.medianL, f.highL, f.per100.median]).toEqual([0, 0, 0, 0]);
  });
});

describe('range and reserve', () => {
  // 0.05 L/km: easy numbers
  const distM = Array.from({ length: 401 }, (_, i) => i * 1000);
  const cumHighL = distM.map((d) => (d / 1000) * 0.05);

  it('enough fuel: no warning, and the distance left counts only down to the reserve', () => {
    const r = fuelRange({
      distM: distM.slice(0, 101),
      cumHighL: cumHighL.slice(0, 101),
      startL: 20,
      reserveL: 3,
    });
    expect(r).toMatchObject({ endL: 15, reserveAtM: null, emptyAtM: null });
    expect(r.kmAfterRoute).toBeCloseTo((15 - 3) / 0.05);
  });
  it('says where the reserve and the end of the tank come', () => {
    const r = fuelRange({ distM, cumHighL, startL: 15, reserveL: 3 });
    expect(r.reserveAtM).toBeCloseTo(240_000);
    expect(r.emptyAtM).toBeCloseTo(300_000);
    expect(r.kmAfterRoute).toBe(0);
    expect(r.endL).toBe(0);
  });
  it('interpolates inside a segment', () => {
    const r = fuelRange({ distM: [0, 1000], cumHighL: [0, 1], startL: 1.5, reserveL: 1 });
    expect(r.reserveAtM).toBeCloseTo(500);
  });
  it('starting below the reserve warns at once', () => {
    expect(fuelRange({ distM, cumHighL, startL: 2, reserveL: 3 }).reserveAtM).toBe(0);
  });
  it('ending exactly on the reserve is not a warning', () => {
    const r = fuelRange({ distM, cumHighL, startL: 23, reserveL: 3 });
    expect(r.reserveAtM).toBeNull();
    expect(r.kmAfterRoute).toBeCloseTo(0);
  });
});

describe('fuel stops', () => {
  const distM = Array.from({ length: 601 }, (_, i) => i * 1000);
  const cumHighL = distM.map((d) => (d / 1000) * 0.05); // 600 km = 30 L
  const st = (id: string, km: number, detourKm = 0): StationOnRoute => ({
    id,
    atM: km * 1000,
    detourM: detourKm * 1000,
  });
  const base = { distM, cumHighL, tankL: 20, startL: 20, reserveL: 3 };
  const plan = (stations: StationOnRoute[], over = {}) =>
    planFuelStops({ ...base, stations, ...over });
  const ids = (p: ReturnType<typeof plan>) => p.stops.map((s) => s.id);

  it('no stop when the tank is enough', () => {
    const p = planFuelStops({
      ...base,
      distM: distM.slice(0, 301),
      cumHighL: cumHighL.slice(0, 301),
      stations: [st('a', 100)],
    });
    expect(p).toMatchObject({ feasible: true, stops: [], problem: null });
    expect(p.endL).toBeCloseTo(5);
  });
  it('one stop when one is enough', () => {
    const p = plan([st('a', 100), st('b', 200), st('c', 330)]);
    expect(p.feasible).toBe(true);
    expect(p.stops).toHaveLength(1);
    // from «a» 500 km remain = 25 L: too far. «b» needs 20 L + 3 reserve: too far.
    expect(ids(p)).toEqual(['c']);
    expect(p.stops[0]!.arrivalL).toBeCloseTo(3.5);
    expect(p.stops[0]!.fillL).toBeCloseTo(16.5);
    expect(p.endL).toBeCloseTo(20 - 13.5);
  });
  it('takes the station with the smaller detour among equals', () => {
    expect(ids(plan([st('far', 320, 6), st('near', 310, 1)]))).toEqual(['near']);
  });
  it('fewer stops win over a shorter detour', () => {
    expect(ids(plan([st('a', 200), st('b', 350), st('c', 320, 4)]))).toEqual(['c']);
  });
  it('the detour burns fuel both ways', () => {
    const p = plan([st('a', 320, 20)]); // 10 km there, 10 km back
    expect(p.stops[0]!.arrivalL).toBeCloseTo(20 - 16 - 0.5);
    expect(p.endL).toBeCloseTo(20 - 0.5 - 14);
  });
  it('a station that would be reached below the reserve does not count', () => {
    const p = plan([st('a', 341)]);
    expect(p.feasible).toBe(false);
    expect(plan([st('a', 340)]).feasible).toBe(true);
  });
  it('chains stops on a long ride', () => {
    const long = Array.from({ length: 1201 }, (_, i) => i * 1000);
    const p = planFuelStops({
      ...base,
      distM: long,
      cumHighL: long.map((d) => (d / 1000) * 0.05),
      stations: [100, 300, 500, 620, 900].map((km) => st(String(km), km)),
    });
    expect(p.feasible).toBe(true);
    expect(ids(p)).toEqual(['300', '620', '900']);
  });
  it('no station at all: says so and where the reserve begins', () => {
    const p = plan([]);
    expect(p).toMatchObject({ feasible: false, stops: [], problem: 'no_station_in_reach' });
    expect(p.reserveAtM).toBeCloseTo(340_000);
    expect(p.emptyAtM).toBeCloseTo(400_000);
  });
  it('a gap in the middle: keeps the reachable stops and reports the gap', () => {
    const p = planFuelStops({
      ...base,
      distM: Array.from({ length: 1001 }, (_, i) => i * 1000),
      cumHighL: Array.from({ length: 1001 }, (_, i) => i * 0.05),
      stations: [st('a', 200), st('b', 900)],
    });
    expect(p.feasible).toBe(false);
    expect(ids(p)).toEqual(['a']);
    expect(p.reserveAtM).toBeCloseTo(540_000);
    expect(p.emptyAtM).toBeCloseTo(600_000);
  });
  it('a nearly empty start must fill up first', () => {
    const p = planFuelStops({
      ...base,
      startL: 4,
      distM: distM.slice(0, 101),
      cumHighL: cumHighL.slice(0, 101),
      stations: [st('a', 15), st('b', 50)],
    });
    expect(ids(p)).toEqual(['a']);
  });
  it('starting below the reserve is reported, even next to a station', () => {
    const p = plan([st('a', 0.0), st('b', 330)], { startL: 2 });
    expect(p.feasible).toBe(false);
    expect(p.reserveAtM).toBe(0);
  });
  it('does not care in which order stations come', () => {
    const s = [st('c', 330), st('a', 100), st('b', 200)];
    expect(ids(plan(s))).toEqual(ids(plan([...s].reverse())));
  });

  it('agrees with trying every combination (300 random routes)', () => {
    let x = 42;
    const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
    let feasible = 0;
    for (let round = 0; round < 300; round++) {
      const km = 200 + Math.floor(rnd() * 900);
      const d = Array.from({ length: km + 1 }, (_, i) => i * 1000);
      let c = 0;
      const cum = d.map((_, i) => (i === 0 ? 0 : (c += 0.03 + rnd() * 0.04)));
      const stations = Array.from({ length: Math.floor(rnd() * 8) }, (_, i) =>
        st(`s${i}`, Math.floor(rnd() * km), Math.floor(rnd() * 5) * 5),
      ).sort((p, q) => p.atM - q.atM);
      const startL = 4 + rnd() * 16;
      const got = planFuelStops({
        distM: d,
        cumHighL: cum,
        stations,
        tankL: 20,
        startL,
        reserveL: 3,
      });

      // brute force over every subset, riding it kilometre by kilometre
      const rate = cum.at(-1)! / d.at(-1)!;
      let best: [number, number] | null = null;
      for (let mask = 0; mask < 1 << stations.length; mask++) {
        const chosen = stations.filter((_, i) => mask & (1 << i));
        let fuel = startL;
        let at = 0;
        let ok = true;
        for (const s of chosen) {
          const i = s.atM / 1000;
          fuel -= cum[i]! - cum[at]! + (s.detourM / 2) * rate;
          if (fuel < 3 - 1e-9) ok = false;
          fuel = 20 - (s.detourM / 2) * rate;
          at = i;
        }
        if (fuel - (cum.at(-1)! - cum[at]!) < 3 - 1e-9) ok = false;
        const cost: [number, number] = [chosen.length, chosen.reduce((t, s) => t + s.detourM, 0)];
        if (ok && (!best || cost[0] < best[0] || (cost[0] === best[0] && cost[1] < best[1])))
          best = cost;
      }
      expect(got.feasible).toBe(best !== null);
      if (best) {
        feasible++;
        expect([got.stops.length, got.stops.reduce((t, s) => t + s.detourM, 0)]).toEqual(best);
      }
    }
    expect(feasible).toBeGreaterThan(50);
    expect(feasible).toBeLessThan(290);
  });
});

describe('calibration from fill-ups', () => {
  const T0 = Date.UTC(2026, 3, 1);
  const day = (n: number) => new Date(T0 + n * 86_400_000);
  /** model says 5 l/100 km everywhere */
  const predictL = (fromKm: number, toKm: number) => (toKm - fromKm) * 0.05;
  const fill = (n: number, odometerKm: number, liters: number, fullTank = true): FillUp => ({
    at: day(n),
    odometerKm,
    liters,
    fullTank,
  });
  /** fills every 200 km for a bike whose true consumption is k × the model */
  const history = (k: number, n: number, noise = (_: number) => 1) =>
    Array.from({ length: n + 1 }, (_, i) => fill(i, 1000 + i * 200, 10 * k * noise(i)));

  it('nothing logged: factor 1, not calibrated', () => {
    expect(calibrate([], predictL)).toEqual({
      factor: 1,
      n: 0,
      km: 0,
      spread: null,
      calibrated: false,
      rejected: [],
    });
    expect(calibrate([fill(0, 1000, 12)], predictL)).toMatchObject({ n: 0, calibrated: false });
  });
  it('one interval moves the factor a third of the way', () => {
    const c = calibrate(history(1.3, 1), predictL);
    expect(c.factor).toBeCloseTo(1.1);
    expect(c).toMatchObject({ n: 1, km: 200, calibrated: false });
  });
  it('needs two intervals and 300 km', () => {
    expect(calibrate(history(1.1, 2), predictL).calibrated).toBe(true);
    const short = [0, 1, 2].map((i) => fill(i, 1000 + i * 100, 5));
    expect(calibrate(short, predictL)).toMatchObject({ n: 2, km: 200, calibrated: false });
  });
  it('one long interval is still not calibrated', () => {
    const c = calibrate([fill(0, 1000, 15), fill(1, 1500, 25)], predictL);
    expect(c).toMatchObject({ n: 1, km: 500, calibrated: false, spread: null });
  });
  it('spread is the sample standard deviation', () => {
    const c = calibrate([fill(0, 1000, 15), fill(1, 1200, 10), fill(2, 1400, 12)], predictL);
    expect(c.spread).toBeCloseTo(Math.sqrt(0.02)); // factors 1.0 and 1.2
  });
  it.each([0.75, 0.9, 1.15, 1.4])('converges to the true factor %d', (k) => {
    const err = [2, 5, 20].map((n) => Math.abs(calibrate(history(k, n), predictL).factor - k));
    expect(err[1]).toBeLessThan(err[0]!);
    expect(err[2]).toBeLessThan(err[1]!);
    expect(err[2]).toBeLessThan(0.05);
  });
  it('reports how much fills differ', () => {
    expect(calibrate(history(1.1, 6), predictL).spread).toBeCloseTo(0);
    const c = calibrate(
      history(1.1, 6, (i) => (i % 2 ? 1.1 : 0.9)),
      predictL,
    );
    expect(c.spread).toBeGreaterThan(0.05);
    expect(c.spread).toBeLessThan(0.2);
  });
  it('a partial fill is added to the next full one', () => {
    const c = calibrate([fill(0, 1000, 15), fill(1, 1100, 4, false), fill(2, 1200, 6)], predictL);
    expect(c.n).toBe(1);
    expect(c.factor).toBeCloseTo(1);
  });
  it('partial fills before the first full one mean nothing', () => {
    const c = calibrate([fill(0, 900, 3, false), fill(1, 1000, 15), fill(2, 1200, 10)], predictL);
    expect(c.n).toBe(1);
    expect(c.factor).toBeCloseTo(1);
  });
  it.each([
    [0.59, true],
    [0.61, false],
    [1.59, false],
    [1.61, true],
  ])('a factor of %d is a logging mistake: %s', (k, rejected) => {
    const c = calibrate(history(k, 1), predictL);
    expect(c.rejected).toHaveLength(rejected ? 1 : 0);
    if (rejected)
      expect(c).toMatchObject({ factor: 1, n: 0, rejected: [{ reason: 'implausible' }] });
  });
  it('an odometer that does not move forward is rejected, and the next interval still works', () => {
    const c = calibrate([fill(0, 1000, 15), fill(1, 900, 10), fill(2, 1100, 10)], predictL);
    expect(c.rejected).toEqual([{ at: day(1), reason: 'odometer' }]);
    expect(c.n).toBe(1);
  });
  it('sorts by time, whatever the order of entry', () => {
    const h = history(1.2, 4);
    expect(calibrate([...h].reverse(), predictL)).toEqual(calibrate(h, predictL));
  });
});
