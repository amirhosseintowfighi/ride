import { describe, expect, it } from 'vitest';
import { bearingDeg, haversineM, headingDelta, lerp, lineLengthM } from './index';

const tehran = { lat: 35.6892, lon: 51.389 };
const karaj = { lat: 35.8327, lon: 50.9915 };

describe('geo', () => {
  it('haversine Tehran–Karaj is ~39 km', () => {
    const d = haversineM(tehran, karaj);
    expect(d).toBeGreaterThan(38_000);
    expect(d).toBeLessThan(40_000);
  });
  it('bearing: due north/east', () => {
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(0, 6);
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(90, 6);
  });
  it('heading delta wraps', () => {
    expect(headingDelta(350, 10)).toBe(20);
    expect(headingDelta(10, 350)).toBe(-20);
    expect(headingDelta(0, 180)).toBe(180);
  });
  it('line length sums segments', () => {
    const mid = lerp(tehran, karaj, 0.5);
    expect(lineLengthM([tehran, mid, karaj])).toBeCloseTo(haversineM(tehran, karaj), -1);
    expect(lineLengthM([tehran])).toBe(0);
  });
});
