import { readFileSync } from 'node:fs';
import type { FuelBike } from '@ride/models';
import { describe, expect, it } from 'vitest';
import { RideEngine } from './engine';
import { parseGpxPoints } from './testing';
import { blockFuelL, rideFuel, savedRideSchema, summarize } from './summary';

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
const load = { riderKg: 85, luggageKg: 10, passengerKg: 0 };
const engine = new RideEngine();
parseGpxPoints(readFileSync(new URL('../fixtures/reference.gpx', import.meta.url), 'utf8')).forEach(
  (p) => engine.add(p),
);
const stats = engine.stats();
const ride = { id: '00000000-0000-4000-8000-000000000001', bikeId: null, title: 'سفر' };

describe('fuel of a recorded ride', () => {
  it('is a plausible range for a middle-sized bike', () => {
    const f = rideFuel(stats.blocks, bike, load)!;
    const per100 = (f.modelL / stats.distanceM) * 100_000;
    expect(per100).toBeGreaterThan(3.5);
    expect(per100).toBeLessThan(7);
    expect(f.lowL).toBeLessThan(f.midL);
    expect(f.midL).toBeLessThan(f.highL);
  });
  it('live and saved numbers agree', () => {
    const live = stats.blocks.reduce(
      (sum, b, i) => sum + blockFuelL(b, stats.blocks[i - 1], bike, load),
      0,
    );
    expect(live).toBeCloseTo(rideFuel(stats.blocks, bike, load)!.modelL, 6);
  });
  it('the personal factor moves the shown range but not what calibration compares with', () => {
    const plain = rideFuel(stats.blocks, bike, load)!;
    const thirsty = rideFuel(stats.blocks, bike, load, {
      factor: 1.2,
      spread: 0.05,
      calibrated: true,
    })!;
    expect(thirsty.midL / plain.midL).toBeGreaterThan(1.12);
    expect(thirsty.modelL).toBe(plain.modelL);
    expect(thirsty.calibrated).toBe(true);
  });
  it('a very short ride has no estimate', () => expect(rideFuel([], bike, load)).toBeNull());
});

describe('the saved ride', () => {
  const saved = summarize(ride, stats, rideFuel(stats.blocks, bike, load))!;
  it('survives JSON and is small enough to list hundreds', () => {
    const json = JSON.stringify(saved);
    expect(savedRideSchema.parse(JSON.parse(json))).toEqual(saved);
    expect(json.length).toBeLessThan(60_000);
  });
  it('the drawn line stays on the ridden one', () => {
    expect(saved.lines).toHaveLength(stats.segments.length);
    expect(saved.lines.flat().length).toBeLessThan(1000);
    expect(saved.lines[0]![0]).toEqual([
      Number(stats.segments[0]![0]!.lon.toFixed(5)),
      Number(stats.segments[0]![0]!.lat.toFixed(5)),
    ]);
  });
  it('has the height profile over the distance', () => {
    expect(saved.profile!.distM.length).toBe(saved.profile!.elevationM.length);
    expect(saved.profile!.distM.at(-1)).toBeLessThanOrEqual(saved.distanceM);
    expect(Math.max(...saved.profile!.elevationM)).toBeGreaterThan(1580);
  });
  it('nothing ridden, nothing to save', () => {
    expect(summarize(ride, new RideEngine().stats(), null)).toBeNull();
  });
});
