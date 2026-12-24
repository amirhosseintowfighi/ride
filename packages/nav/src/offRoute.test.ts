import { describe, expect, it } from 'vitest';
import { OffRouteDetector } from './offRoute';
import type { Fix, Snap } from './route';

interface S {
  off: number;
  speed?: number | null;
  heading?: number | null;
  acc?: number | null;
}
/** one sample a second on a road that runs north; returns the status after each */
function run(samples: S[], stepMs = 1000) {
  const d = new OffRouteDetector();
  return samples.map(({ off, speed = 15, heading = 0, acc = 5 }, i) =>
    d.update(
      {
        lat: 0,
        lon: 0,
        t: i * stepMs,
        speedMps: speed,
        headingDeg: heading,
        accuracyM: acc,
      } as Fix,
      { offM: off, alongM: 0, bearingDeg: 0, point: { lat: 0, lon: 0 } } as Snap,
    ),
  );
}
const rep = (n: number, s: S) => Array.from({ length: n }, () => s);

describe('leaving the route', () => {
  it('takes more than 40 m for more than 5 s', () => {
    expect(run(rep(6, { off: 41 }))).toEqual(Array(6).fill('on'));
    expect(run(rep(7, { off: 41 })).at(-1)).toBe('away');
    expect(run(rep(60, { off: 40 })).at(-1)).toBe('on');
  });
  it('one good fix starts the count again', () => {
    expect(run([...rep(5, { off: 90 }), { off: 10 }, ...rep(6, { off: 90 })]).at(-1)).toBe('on');
  });
  it('one bad fix after a tunnel is not enough', () => {
    expect(run([{ off: 0 }, { off: 300 }], 60_000)).toEqual(['on', 'on']);
  });
  it('a vague fix has to be further out, and a useless one is ignored', () => {
    expect(run(rep(30, { off: 60, acc: 40 })).at(-1)).toBe('on');
    expect(run(rep(30, { off: 75, acc: 40 })).at(-1)).toBe('away');
    expect(run(rep(30, { off: 500, acc: 51 })).at(-1)).toBe('on');
    expect(run(rep(7, { off: 41, acc: null })).at(-1)).toBe('away');
  });
  it('a stop beside the road is not leaving it', () => {
    expect(run(rep(300, { off: 80, speed: 0.4 })).at(-1)).toBe('on');
    expect(
      run([...rep(4, { off: 80 }), { off: 80, speed: 0 }, ...rep(5, { off: 80 })]).at(-1),
    ).toBe('on');
  });
  it('works without speed and heading', () => {
    expect(run(rep(7, { off: 50, speed: null, heading: null })).at(-1)).toBe('away');
  });
});

describe('riding against the route', () => {
  const against = { off: 5, heading: 180 };
  it('counts after 10 s', () => {
    expect(run(rep(11, against)).at(-1)).toBe('on');
    expect(run(rep(12, against)).at(-1)).toBe('wrong_way');
  });
  it('not for a U-turn at walking pace, nor for a crooked bit of road', () => {
    expect(run(rep(30, { ...against, speed: 2 })).at(-1)).toBe('on');
    expect(run(rep(30, { off: 5, heading: 110 })).at(-1)).toBe('on');
  });
  it('ends when the rider turns round', () => {
    expect(run([...rep(12, against), ...rep(3, { off: 5 })]).at(-1)).toBe('on');
  });
});

describe('coming back', () => {
  const gone = rep(7, { off: 100 });
  it('needs 25 m for 2 s: between 25 and 40 m nothing changes', () => {
    expect(run([...gone, ...rep(60, { off: 30 })]).at(-1)).toBe('away');
    expect(run([...gone, ...rep(2, { off: 25 })]).at(-1)).toBe('away');
    expect(run([...gone, ...rep(3, { off: 25 })]).at(-1)).toBe('on');
  });
  it('crossing the route is not coming back', () => {
    expect(run([...gone, { off: 20 }, { off: 5 }, { off: 30 }, { off: 80 }]).at(-1)).toBe('away');
  });
  it('coming back the wrong way does not count', () => {
    expect(run([...gone, ...rep(20, { off: 5, heading: 180 })]).at(-1)).toBe('away');
  });
  it('does not flicker around 40 m', () => {
    const wobble = Array.from({ length: 120 }, (_, i) => ({ off: i % 2 ? 44 : 34 }));
    expect(new Set(run(wobble))).toEqual(new Set(['on']));
    expect(new Set(run([...gone, ...wobble]).slice(7))).toEqual(new Set(['away']));
  });
});
