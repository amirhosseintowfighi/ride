import { describe, expect, it } from 'vitest';
import { Motion, type Reading } from './motion';
import { at } from './testRide';

const r = (x: number, y: number, t: number, over: Partial<Reading> = {}): Reading => ({
  ...at(x, y),
  t: t * 1000,
  speedMps: null,
  headingDeg: null,
  accuracyM: 5,
  ...over,
});

describe('speed and heading', () => {
  it('what the phone reports is used', () => {
    const m = new Motion();
    m.add(r(0, 0, 0));
    expect(m.add(r(15, 0, 1, { speedMps: 14, headingDeg: 88 }))).toMatchObject({
      speedMps: 14,
      headingDeg: 88,
    });
  });
  it('without them, both come from the way covered', () => {
    const m = new Motion();
    expect(m.add(r(0, 0, 0))).toMatchObject({ speedMps: null, headingDeg: null });
    const fix = m.add(r(15, 0, 1));
    expect(fix.speedMps).toBeCloseTo(15, 1);
    expect(fix.headingDeg).toBeCloseTo(90, 0);
  });
  it('a heading of exactly 0 is only believed when the rider goes north', () => {
    const m = new Motion();
    m.add(r(0, 0, 0));
    expect(m.add(r(15, 0, 1, { speedMps: 15, headingDeg: 0 })).headingDeg).toBeCloseTo(90, 0);
    expect(m.add(r(15, 15, 2, { speedMps: 15, headingDeg: 0 })).headingDeg).toBe(0);
  });
  it('a speed of exactly 0 is not believed while covering ground', () => {
    const m = new Motion();
    m.add(r(0, 0, 0));
    expect(m.add(r(15, 0, 1, { speedMps: 0 })).speedMps).toBeCloseTo(15, 1);
    expect(m.add(r(15.5, 0, 2, { speedMps: 0 })).speedMps).toBe(0);
  });
  it('slow riding is measured over several fixes, noise of a parked phone is not riding', () => {
    const slow = new Motion();
    let fix = slow.add(r(0, 0, 0));
    for (let i = 1; i <= 8; i++) fix = slow.add(r(4 * i, 0, i));
    expect(fix.speedMps).toBeCloseTo(4, 0);
    expect(fix.headingDeg).toBeCloseTo(90, 0);
    const parked = new Motion();
    for (let i = 0; i < 20; i++) fix = parked.add(r((i % 3) - 1, ((i * 7) % 5) - 2, i));
    expect(fix.speedMps).toBeLessThan(1);
  });
  it('after a gap nothing is guessed from the old place', () => {
    const m = new Motion();
    m.add(r(0, 0, 0));
    expect(m.add(r(900, 0, 60))).toMatchObject({ speedMps: null, headingDeg: null });
  });
});
