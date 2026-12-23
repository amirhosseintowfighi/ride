import { describe, expect, it } from 'vitest';
import {
  curvatureDegPerKm,
  elevationGainM,
  fillGaps,
  haversineM,
  maxSustainedGradePct,
  resample,
  smooth,
  turnRadiusM,
} from './index';

const A = { lat: 36, lon: 51 };
/** metres → degrees, at 36° N */
const at = (eastM: number, northM: number) => ({
  lat: 36 + northM / 111_195,
  lon: 51 + eastM / (111_195 * Math.cos((36 * Math.PI) / 180)),
});

describe('resample', () => {
  it('gives equal steps, keeps both ends, and reports the distance of each point', () => {
    const r = resample([A, at(1030, 0), at(1030, 500)], 50);
    expect(r.points[0]).toEqual(A);
    expect(r.points.at(-1)).toEqual(at(1030, 500));
    expect(r.distM.at(-1)).toBeCloseTo(1530, -1);
    const steps = r.distM.slice(1).map((d, i) => d - r.distM[i]!);
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.01);
    expect(Math.max(...steps)).toBeLessThanOrEqual(50.01);
  });
  it('ignores repeated points', () => {
    const r = resample([A, A, at(100, 0), at(100, 0)], 50);
    expect(r.points).toHaveLength(3);
    expect(r.distM.every((d, i) => i === 0 || d > r.distM[i - 1]!)).toBe(true);
  });
  it('a line without length is one point', () => {
    expect(resample([A, A], 50)).toEqual({ points: [A], distM: [0] });
    expect(resample([], 50)).toEqual({ points: [], distM: [] });
  });
  it('the points lie on the original line', () => {
    const r = resample([A, at(1000, 0)], 100);
    r.points.forEach((p, i) => expect(haversineM(A, p)).toBeCloseTo(i * 100, 0));
  });
});

describe('curvature', () => {
  const circle = (radius: number, n = 4000, turn = 2 * Math.PI) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = (i / n) * turn;
      return at(radius * Math.sin(t), radius * (1 - Math.cos(t)));
    });
  it('a straight line has no bends', () => {
    const { points } = resample([A, at(5000, 0)], 50);
    expect(curvatureDegPerKm(points)).toBeLessThan(0.5);
    expect(Math.min(...turnRadiusM(points))).toBeGreaterThan(10_000);
  });
  it.each([100, 200, 500])('recovers the radius of a %d m circle', (radius) => {
    const { points } = resample(circle(radius), 20);
    const mid = turnRadiusM(points).slice(2, -2);
    for (const r of mid) expect(Math.abs(r - radius) / radius).toBeLessThan(0.05);
    // 360° over 2πr
    const perKm = (360 / (2 * Math.PI * radius)) * 1000;
    expect(Math.abs(curvatureDegPerKm(points) - perKm) / perKm).toBeLessThan(0.05);
  });
  it('left and right bends both count', () => {
    const zigzag = Array.from({ length: 11 }, (_, i) => at(i * 100, (i % 2) * 100));
    expect(curvatureDegPerKm(zigzag)).toBeCloseTo((9 * 90) / (10 * 0.14142), -1);
  });
  it('fewer than three points have no curvature', () => {
    expect(curvatureDegPerKm([A])).toBe(0);
    expect(turnRadiusM([A, at(10, 0)])).toEqual([Infinity, Infinity]);
  });
});

describe('elevation', () => {
  it('interpolates gaps and extends the ends', () => {
    expect(fillGaps([null, 10, null, null, 40, null])).toEqual([10, 10, 20, 30, 40, 40]);
  });
  it('no data at all stays unknown', () => {
    expect(fillGaps([null, null])).toBeNull();
    expect(fillGaps([])).toBeNull();
  });
  it('smoothing keeps a straight slope and flattens a spike', () => {
    const slope = Array.from({ length: 20 }, (_, i) => i * 5);
    smooth(slope, 2)
      .slice(2, -2)
      .forEach((v, i) => expect(v).toBeCloseTo(slope[i + 2]!));
    const spike = [0, 0, 0, 50, 0, 0, 0];
    expect(Math.max(...smooth(spike, 2))).toBe(10);
  });
  it('gain counts climbs, not the noise of the height model', () => {
    const noisy = Array.from({ length: 200 }, (_, i) => 1000 + (i % 2) * 4);
    expect(elevationGainM(noisy)).toBe(0);
    expect(elevationGainM([1000, 1300, 1100, 1500])).toBe(700);
    expect(elevationGainM([1500, 1000])).toBe(0);
  });
  it('a slow climb in small steps still counts in full', () => {
    const climb = Array.from({ length: 101 }, (_, i) => i * 3);
    expect(elevationGainM(climb)).toBeGreaterThanOrEqual(290);
    expect(elevationGainM(climb)).toBeLessThanOrEqual(300);
  });
  it('sustained grade looks at 500 m, not at one steep step', () => {
    const dist = Array.from({ length: 41 }, (_, i) => i * 50);
    const step = dist.map((d) => (d >= 1000 ? 10 : 0)); // 10 m in 50 m = 20 %
    expect(maxSustainedGradePct(dist, step, 500)).toBeCloseTo(2);
    expect(
      maxSustainedGradePct(
        dist,
        dist.map((d) => d * 0.08),
        500,
      ),
    ).toBeCloseTo(8);
    expect(
      maxSustainedGradePct(
        dist,
        dist.map((d) => 500 - d * 0.09),
        500,
      ),
    ).toBeCloseTo(9);
  });
  it('a route shorter than the window uses its whole length', () => {
    expect(maxSustainedGradePct([0, 100, 200], [0, 5, 10], 500)).toBeCloseTo(5);
    expect(maxSustainedGradePct([0], [5], 500)).toBe(0);
  });
});
