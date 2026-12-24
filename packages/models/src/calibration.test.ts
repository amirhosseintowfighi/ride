import { describe, expect, it } from 'vitest';
import { calibrate, mixedLitresPerKm, predictInterval, type LoggedFill } from './calibration';
import type { FuelBike } from './fuel';

const bike: FuelBike = {
  // the seeded R 1250 GS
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
const load = { riderKg: 85, luggageKg: 0, passengerKg: 0 };
const fill = (day: number, odometerKm: number, liters: number, recordedKm = 0, recordedL = 0) =>
  ({
    at: new Date(Date.UTC(2026, 4, day)),
    odometerKm,
    liters,
    fullTank: true,
    recordedKm,
    recordedL,
  }) satisfies LoggedFill;

describe('what the model expects between two fill-ups', () => {
  it('mixed riding is a plausible number, more for a heavier load', () => {
    const l = mixedLitresPerKm(bike, load) * 100;
    expect(l).toBeGreaterThan(3);
    expect(l).toBeLessThan(6.5);
    expect(mixedLitresPerKm(bike, { ...load, passengerKg: 70 }) * 100).toBeGreaterThan(l);
  });
  it('recorded kilometres use the recording, the others the mixed number', () => {
    const fills = [fill(1, 1000, 10), fill(5, 1200, 9, 150, 7)];
    expect(predictInterval(fills, 0.04)(1000, 1200)).toBeCloseTo(7 + 50 * 0.04);
  });
  it('a recording longer than the odometer says is scaled down', () => {
    const fills = [fill(1, 1000, 10), fill(5, 1200, 9, 220, 11)];
    expect(predictInterval(fills, 0.04)(1000, 1200)).toBeCloseTo(10);
  });
  it('partial fill-ups in between keep their recordings', () => {
    const fills = [
      fill(1, 1000, 10),
      { ...fill(3, 1100, 4, 100, 5), fullTank: false },
      fill(5, 1200, 6, 100, 4),
    ];
    expect(predictInterval(fills, 0.04)(1000, 1200)).toBeCloseTo(9);
  });
});

describe('the rules of the work order', () => {
  const l = 0.04;
  const run = (fills: LoggedFill[]) => calibrate(fills, predictInterval(fills, l));
  it('needs two intervals and 300 km', () => {
    expect(run([fill(1, 0, 9), fill(2, 400, 17)]).calibrated).toBe(false);
    expect(run([fill(1, 0, 9), fill(2, 149, 6), fill(3, 299, 6)]).calibrated).toBe(false);
    expect(run([fill(1, 0, 9), fill(2, 150, 6), fill(3, 300, 6)]).calibrated).toBe(true);
  });
  it('refuses factors outside 0.6 to 1.6 and keeps the edges', () => {
    const c = run([fill(1, 0, 9), fill(2, 100, 2.39), fill(3, 200, 6.41), fill(4, 300, 6.39)]);
    expect(c.rejected.map((r) => r.reason)).toEqual(['implausible', 'implausible']);
    expect(c.n).toBe(1);
  });
  it('is pulled towards 1: two intervals at 1.3 give 1.15', () => {
    expect(run([fill(1, 0, 9), fill(2, 200, 10.4), fill(3, 400, 10.4)]).factor).toBeCloseTo(1.15);
  });
});
