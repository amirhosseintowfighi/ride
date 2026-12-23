import { describe, expect, it } from 'vitest';
import { speedProfile, type RoadStep } from './index';

const step = (over: Partial<RoadStep> = {}): RoadStep => ({
  lengthM: 50,
  highway: 'secondary',
  surface: 'paved',
  radiusM: Infinity,
  ...over,
});
const km = (n: number, over: Partial<RoadStep> = {}) =>
  Array.from({ length: n * 20 }, () => step(over));
const top = (steps: RoadStep[], cruise = 100) => Math.max(...speedProfile(steps, cruise).v) * 3.6;

describe('speed profile', () => {
  it('starts and ends standing, with one speed per joint', () => {
    const p = speedProfile(km(5), 100);
    expect(p.v).toHaveLength(101);
    expect([p.v[0], p.v.at(-1)]).toEqual([0, 0]);
    expect(p.etaS).toHaveLength(101);
    expect(p.etaS[0]).toBe(0);
  });
  it('better roads are ridden faster', () => {
    const speeds = (
      ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential'] as const
    ).map((highway) => top(km(5, { highway })));
    expect(speeds).toEqual([...speeds].sort((a, b) => b - a));
    expect(new Set(speeds).size).toBe(speeds.length);
  });
  it('an unknown road is assumed to be an ordinary one', () => {
    expect(top(km(5, { highway: 'unknown' }))).toBeCloseTo(65);
  });
  it('gravel is slower than asphalt on the same road, and a track is slow anyway', () => {
    expect(top(km(5, { surface: 'unpaved' }))).toBeLessThanOrEqual(40);
    expect(top(km(5, { highway: 'track', surface: 'unpaved' }))).toBeLessThan(35);
  });
  it('the rider’s own cruising speed is the limit', () => {
    expect(top(km(5, { highway: 'trunk' }), 70)).toBeCloseTo(70);
  });
  it.each([
    [15, 18, 28],
    [50, 35, 48],
    [150, 60, 80],
  ])('a bend of %d m radius is taken at %d–%d km/h', (radiusM, lo, hi) => {
    const p = speedProfile(
      [
        ...km(2, { highway: 'trunk' }),
        step({ highway: 'trunk', radiusM }),
        ...km(2, { highway: 'trunk' }),
      ],
      100,
    );
    const inBend = p.v[40]! * 3.6;
    expect(inBend).toBeGreaterThan(lo);
    expect(inBend).toBeLessThan(hi);
  });
  it('brakes and accelerates like a motorcycle, not like a jump', () => {
    const steps = [...km(1), step({ radiusM: 10 }), ...km(1)];
    const { v } = speedProfile(steps, 100);
    steps.forEach((s, i) => {
      const a = (v[i + 1]! ** 2 - v[i]! ** 2) / (2 * s.lengthM);
      expect(a).toBeLessThanOrEqual(1.5 + 1e-9);
      expect(a).toBeGreaterThanOrEqual(-2 - 1e-9);
    });
  });
  it('time only moves forward, and matches distance over speed', () => {
    const { etaS } = speedProfile(km(50), 100);
    expect(etaS.every((t, i) => i === 0 || t > etaS[i - 1]!)).toBe(true);
    expect(etaS.at(-1)).toBeGreaterThan((50 / 70) * 3600);
    expect(etaS.at(-1)).toBeLessThan((50 / 70) * 3600 * 1.05);
  });
  it('a winding pass takes longer than the straight road', () => {
    const pass = km(10).map((s, i) => (i % 6 === 0 ? { ...s, radiusM: 15 } : s));
    expect(speedProfile(pass, 100).etaS.at(-1)).toBeGreaterThan(
      speedProfile(km(10), 100).etaS.at(-1)! * 1.3,
    );
  });
  it('one short step and an empty route work', () => {
    expect(speedProfile([step({ lengthM: 5 })], 100).etaS.at(-1)).toBeGreaterThan(0);
    expect(speedProfile([], 100)).toEqual({ v: [0], etaS: [0] });
  });
});
