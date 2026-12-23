import { haversineM } from '@ride/geo';
import { describe, expect, it } from 'vitest';
import { locate, navRoute, remainingS, snap, type Fix } from './route';
import { at, road } from './testRide';

const fix = (x: number, y: number, over: Partial<Fix> = {}): Fix => ({
  ...at(x, y),
  t: 0,
  speedMps: 15,
  headingDeg: null,
  accuracyM: 5,
  ...over,
});
/** up, a tight hairpin 30 m to the side, and down again */
const hairpin = navRoute(
  road([
    [0, 0],
    [0, 1000],
    [30, 1000],
    [30, 0],
  ]),
);

describe('the route line', () => {
  it('measures itself and drops doubled points', () => {
    const r = navRoute({
      ...road([
        [0, 0],
        [0, 500],
        [0, 500],
        [300, 500],
      ]),
      maneuvers: [],
    });
    expect(r.line).toHaveLength(3);
    expect(r.lengthM).toBeCloseTo(800, 0);
    expect(() =>
      navRoute({
        ...road([
          [0, 0],
          [0, 1],
        ]),
        geometry: [[51, 36]],
      }),
    ).toThrow(RangeError);
  });

  it("puts maneuvers on our own line although the provider's distances are off", () => {
    const input = road([
      [0, 0],
      [0, 20_000],
      [5000, 20_000],
    ]);
    input.maneuvers.forEach(
      (m) => ((m as { distanceFromStartM: number }).distanceFromStartM *= 1.01),
    );
    const r = navRoute({ ...input, distanceM: input.distanceM * 1.002 });
    expect(r.maneuvers.map((m) => Math.round(m.atM / 100) * 100)).toEqual([0, 20_000, 25_000]);
  });

  it('keeps maneuvers in order where the route passes the same place twice', () => {
    const r = navRoute(
      road([
        [0, 0],
        [0, 1000],
        [400, 1000],
        [400, 500],
        [-400, 500],
      ]),
    );
    const at = r.maneuvers.map((m) => m.atM);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[3]).toBeCloseTo(1900, -1);
  });

  it('knows where the stops are', () => {
    const input = road([
      [0, 0],
      [0, 1000],
      [1000, 1000],
    ]);
    const r = navRoute({ ...input, waypoints: [at(0, 0), at(5, 1000), at(1000, 1000)] });
    expect(r.stops.map((s) => Math.round(s.atM / 10) * 10)).toEqual([0, 1000, 2000]);
  });
});

describe('snap', () => {
  it('measures along and off the route', () => {
    const s = snap(hairpin, at(-20, 400));
    expect(s.alongM).toBeCloseTo(400, 0);
    expect(s.offM).toBeCloseTo(20, 1);
    expect(haversineM(s.point, at(0, 400))).toBeLessThan(0.5);
    expect(s.bearingDeg).toBeCloseTo(0, 0);
  });
  it('stops at both ends', () => {
    expect(snap(hairpin, at(0, -300))).toMatchObject({ alongM: 0 });
    expect(snap(hairpin, at(0, -300)).offM).toBeCloseTo(300, 0);
    expect(snap(hairpin, at(30, -300)).alongM).toBeCloseTo(hairpin.lengthM, 0);
  });
  it('looks only at the asked stretch', () => {
    expect(snap(hairpin, at(30, 400), 0, 900).alongM).toBeCloseTo(400, 0);
  });
});

describe('locate', () => {
  it('on a hairpin, noise towards the other leg does not move the rider there', () => {
    // 18 m to the right: closer to the way down (12 m) than to the way up (18 m)
    expect(locate(hairpin, fix(18, 500, { headingDeg: 0 }), 480).alongM).toBeCloseTo(500, 0);
    expect(locate(hairpin, fix(12, 500, { headingDeg: 180 }), 1510).alongM).toBeCloseTo(1530, 0);
  });
  it('without a heading, the place before decides', () => {
    expect(locate(hairpin, fix(16, 500), 480).alongM).toBeCloseTo(500, 0);
    expect(locate(hairpin, fix(14, 500), 1510).alongM).toBeCloseTo(1530, 0);
  });
  it('a heading at walking pace is ignored', () => {
    const f = fix(10, 500, { headingDeg: 180, speedMps: 1 });
    expect(locate(hairpin, f, null).alongM).toBeCloseTo(500, 0);
  });
  it('after a shortcut, finds the rider further on', () => {
    const long = navRoute(
      road([
        [0, 0],
        [0, 5000],
        [2000, 5000],
        [2000, 0],
      ]),
    );
    expect(locate(long, fix(2000, 1000, { headingDeg: 180 }), 300).alongM).toBeCloseTo(11_000, -1);
  });
});

it('remaining time follows the plan, not the average speed', () => {
  const r = navRoute({
    ...road([
      [0, 0],
      [0, 1000],
    ]),
    profile: { distM: [0, 500, 1000], etaS: [0, 100, 120] },
  });
  expect(remainingS(r, 0)).toBe(120);
  expect(remainingS(r, r.lengthM / 4)).toBeCloseTo(70, 3);
  expect(remainingS(r, r.lengthM / 2)).toBeCloseTo(20, 3);
  expect(remainingS(r, r.lengthM + 50)).toBe(0);
});
