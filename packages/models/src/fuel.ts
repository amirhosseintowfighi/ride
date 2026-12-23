/**
 * Fuel model (PLAN §4): energy at the wheel → litres, per ~50 m of road.
 * CdA, Crr and the efficiencies are engineering estimates, so every result is a range.
 */

/** Net calorific value of gasoline, J per litre */
const LHV_J_PER_L = 32.0e6;
export const GASOLINE_KG_PER_L = 0.745;
const G = 9.80665;

export interface FuelBike {
  massKg: number;
  /** false: massKg is a dry figure, the model adds a full tank */
  massIncludesFuel: boolean;
  tankL: number;
  reserveFraction: number;
  /** includes an upright rider */
  cdA: number;
  crrAsphalt: number;
  crrUnpaved: number;
  etaEngine: number;
  etaDrivetrain: number;
  auxPowerW: number;
  idleLph: number;
}

export interface Load {
  riderKg: number;
  luggageKg: number;
  passengerKg: number;
}

export interface FuelSegment {
  lengthM: number;
  /** speed at the start and at the end, m/s */
  v0: number;
  v1: number;
  gradePct: number;
  altitudeM: number;
  tempC: number;
  /** wind against the rider, m/s; negative = from behind */
  headwindMs: number;
  /** unknown counts as paved: the caller reports how much of the route is unknown */
  surface: 'paved' | 'unpaved' | 'unknown';
}

/** How one Monte Carlo sample differs from the nominal bike: multipliers, and a wind error in m/s. */
interface Variation {
  mass: number;
  cdA: number;
  crr: number;
  eta: number;
  windMs: number;
}
const NOMINAL: Variation = { mass: 1, cdA: 1, crr: 1, eta: 1, windMs: 0 };

/** The parts of a segment that don't change between samples. */
interface Prepared {
  dt: number;
  v: number;
  windMs: number;
  halfRho: number;
  /** N per kg: rolling (without the bike's Crr variation) and grade + acceleration */
  rollPerKg: number;
  slopeAccelPerKg: number;
}

function prepare(bike: FuelBike, s: FuelSegment): Prepared {
  const v = (s.v0 + s.v1) / 2;
  if (!(v > 0)) throw new RangeError('segment without speed');
  const theta = Math.atan(s.gradePct / 100);
  const pressure = 101_325 * (1 - 2.25577e-5 * s.altitudeM) ** 5.25588;
  const crr = s.surface === 'unpaved' ? bike.crrUnpaved : bike.crrAsphalt;
  return {
    dt: s.lengthM / v,
    v,
    windMs: s.headwindMs,
    halfRho: (0.5 * pressure) / (287.05 * (s.tempC + 273.15)),
    rollPerKg: crr * G * Math.cos(theta),
    slopeAccelPerKg: G * Math.sin(theta) + (s.v1 ** 2 - s.v0 ** 2) / (2 * s.lengthM),
  };
}

function totalMassKg(bike: FuelBike, load: Load): number {
  const fuel = bike.massIncludesFuel ? 0 : bike.tankL * GASOLINE_KG_PER_L;
  return bike.massKg + fuel + load.riderKg + load.luggageKg + load.passengerKg;
}

function litres(bike: FuelBike, massKg: number, p: Prepared, x: Variation): number {
  const air = p.v + p.windMs + x.windMs;
  const force =
    massKg * x.mass * (p.rollPerKg * x.crr + p.slopeAccelPerKg) +
    p.halfRho * bike.cdA * x.cdA * air * Math.abs(air);
  const engineW = Math.max(force * p.v, 0) / bike.etaDrivetrain + bike.auxPowerW;
  const work = (engineW / (bike.etaEngine * x.eta * LHV_J_PER_L)) * p.dt;
  return Math.max(work, (bike.idleLph / 3600) * p.dt); // never less than idling
}

export function segmentFuelL(bike: FuelBike, load: Load, segment: FuelSegment): number {
  return litres(bike, totalMassKg(bike, load), prepare(bike, segment), NOMINAL);
}

/** Small seeded generator (mulberry32): the same trip always shows the same numbers. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
/** Standard normal, cut at ±2.5 so no sample gets an absurd bike. */
function normal(rnd: () => number): number {
  const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  return Math.max(-2.5, Math.min(2.5, z));
}

export interface CalibrationUse {
  factor: number;
  spread: number | null;
  calibrated: boolean;
}

export interface FuelInput {
  bike: FuelBike;
  load: Load;
  segments: readonly FuelSegment[];
  /** whether headwindMs comes from a forecast; without one the wind is far less certain */
  windKnown?: boolean;
  calibration?: CalibrationUse;
  samples?: number;
  seed?: number;
}

export interface FuelPrediction {
  distanceKm: number;
  /** P10, median and P90 of the simulated trips */
  lowL: number;
  medianL: number;
  highL: number;
  per100: { low: number; median: number; high: number };
  /** litres used up to the start of each segment, then the total: the simulated trips behind
   * medianL and highL, so each curve is one consistent ride */
  cumMedianL: number[];
  cumHighL: number[];
  calibrated: boolean;
}

export function predictFuel(input: FuelInput): FuelPrediction {
  const { bike, load, segments, windKnown = false, samples = 200, seed = 1 } = input;
  const cal = input.calibration ?? { factor: 1, spread: null, calibrated: false };
  const mass = totalMassKg(bike, load);
  const prepared = segments.map((s) => prepare(bike, s));
  const rnd = random(seed);
  // Error of the average head wind over the trip. No forecast: a typical 3 m/s wind is ~2 m/s at
  // rider height, from any direction, so ~1.5 m/s along the road.
  const windSd = windKnown ? 0.7 : 1.5;

  const runs = Array.from({ length: samples }, () => {
    // PLAN §4 bounds (CdA ±15 %, Crr ±25 %, η ±15 %, mass ±5 %) are read as two standard deviations.
    // Once calibrated, the rider's own fill-ups say how much the bike varies.
    const x: Variation = cal.calibrated
      ? { ...NOMINAL, windMs: windSd * normal(rnd) }
      : {
          mass: 1 + 0.025 * normal(rnd),
          cdA: 1 + 0.075 * normal(rnd),
          crr: 1 + 0.125 * normal(rnd),
          eta: 1 + 0.075 * normal(rnd),
          windMs: windSd * normal(rnd),
        };
    const scale =
      cal.factor * (cal.calibrated ? 1 + Math.max(cal.spread ?? 0, 0.03) * normal(rnd) : 1);
    let total = 0;
    for (const p of prepared) total += litres(bike, mass, p, x);
    return { x, scale, total: total * scale };
  }).sort((a, b) => a.total - b.total);

  const at = (q: number) => runs[Math.round(q * (runs.length - 1))]!;
  const curve = ({ x, scale }: (typeof runs)[number]) => {
    const cum = [0];
    for (const p of prepared) cum.push(cum.at(-1)! + litres(bike, mass, p, x) * scale);
    return cum;
  };
  const distanceKm = segments.reduce((sum, s) => sum + s.lengthM, 0) / 1000;
  const per100 = (l: number) => (distanceKm > 0 ? (l / distanceKm) * 100 : 0);
  const [low, median, high] = [at(0.1), at(0.5), at(0.9)];
  return {
    distanceKm,
    lowL: low.total,
    medianL: median.total,
    highL: high.total,
    per100: { low: per100(low.total), median: per100(median.total), high: per100(high.total) },
    cumMedianL: curve(median),
    cumHighL: curve(high),
    calibrated: cal.calibrated,
  };
}

/** Value of a curve given at distances `distM`, at any distance. */
export function valueAt(distM: readonly number[], values: readonly number[], d: number): number {
  if (d <= distM[0]!) return values[0]!;
  let lo = 0;
  let hi = distM.length - 1;
  if (d >= distM[hi]!) return values[hi]!;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (distM[mid]! <= d) lo = mid;
    else hi = mid;
  }
  const f = (d - distM[lo]!) / (distM[hi]! - distM[lo]!);
  return values[lo]! + (values[hi]! - values[lo]!) * f;
}

/** Tolerance for "exactly on the reserve": a millilitre is below any gauge. */
export const EPS_L = 1e-6;

/** First distance where a rising curve goes above `level`; null = never. */
export function distanceAbove(
  distM: readonly number[],
  cum: readonly number[],
  level: number,
): number | null {
  const i = cum.findIndex((c) => c > level + EPS_L);
  if (i === -1) return null;
  if (i === 0) return distM[0]!;
  const f = Math.max(0, level - cum[i - 1]!) / (cum[i]! - cum[i - 1]!);
  return distM[i - 1]! + (distM[i]! - distM[i - 1]!) * f;
}

export interface FuelRange {
  /** litres left at the end, never below 0 */
  endL: number;
  /** where the reserve starts / the tank is empty; null = not on this route */
  reserveAtM: number | null;
  emptyAtM: number | null;
  /** «~X km more» after the route, down to the reserve */
  kmAfterRoute: number;
}

/** Uses the high (P90) curve: better to stop early than to push the bike. */
export function fuelRange(o: {
  distM: readonly number[];
  cumHighL: readonly number[];
  startL: number;
  reserveL: number;
}): FuelRange {
  const total = o.cumHighL.at(-1) ?? 0;
  const km = (o.distM.at(-1) ?? 0) / 1000;
  const endL = Math.max(0, o.startL - total);
  const above = (level: number) => (level < 0 ? 0 : distanceAbove(o.distM, o.cumHighL, level));
  return {
    endL,
    reserveAtM: above(o.startL - o.reserveL),
    emptyAtM: above(o.startL),
    kmAfterRoute: total > 0 ? Math.max(0, endL - o.reserveL) / (total / km) : 0,
  };
}
