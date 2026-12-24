import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import truth from '../fixtures/reference.json';
import { RideEngine, type TrackPoint } from './engine';
import { parseGpxPoints } from './testing';

const M = 1 / 111_194.93; // degrees of latitude per metre
const T0 = Date.UTC(2026, 4, 1, 5);
/** north of the start by `m` metres, `s` seconds after it */
const at = (s: number, m: number, over: Partial<TrackPoint> = {}): TrackPoint => ({
  t: T0 + s * 1000,
  lat: 36 + m * M,
  lon: 51,
  alt: null,
  acc: 5,
  speed: null,
  heading: null,
  ...over,
});
/** `seconds` at `mps`, one fix a second, from metre `from` at second `s0` (which is not repeated) */
const ride = (s0: number, from: number, seconds: number, mps: number) =>
  Array.from({ length: seconds }, (_, i) =>
    at(s0 + i + 1, from + (i + 1) * mps, { speed: mps, heading: mps ? 0 : null }),
  );
function run(points: TrackPoint[], e = new RideEngine()) {
  points.forEach((p) => e.add(p));
  return e;
}

const reference = () =>
  parseGpxPoints(readFileSync(new URL('../fixtures/reference.gpx', import.meta.url), 'utf8'));

describe('the reference ride: noisy fixes, two traffic lights, a photo stop, a wild fix', () => {
  const s = run(reference()).stats();
  const near = (value: number, wanted: number, share: number) =>
    expect(Math.abs(value - wanted) / wanted).toBeLessThan(share);
  it('distance within 1 %', () => near(s.distanceM, truth.distanceM, 0.01));
  it('moving time within 2 %', () => near(s.movingS, truth.movingS, 0.02));
  it('elapsed time exactly', () => expect(s.elapsedS).toBe(truth.elapsedS));
  it('average speed within 2 %', () =>
    near(s.avgKph!, truth.distanceM / truth.movingS / (1 / 3.6), 0.02));
  it('top speed within 8 %, not the wild fix', () => near(s.maxKph!, truth.maxKph, 0.08));
  it('climb within 8 %', () => near(s.gainM!, truth.gainM, 0.08));
  it('heights within 15 m', () => {
    expect(Math.abs(s.minAltM! - truth.minAltM)).toBeLessThan(15);
    expect(Math.abs(s.maxAltM! - truth.maxAltM)).toBeLessThan(15);
  });
  it('was never auto-stopped', () => expect(s.phase).toBe('recording'));
});

describe('standing and moving', () => {
  it('a parked bike rides nowhere, whatever the GPS says', () => {
    const drift = Array.from({ length: 170 }, (_, i) =>
      at(i, 8 * Math.sin(i / 9), { speed: 0.4 * Math.abs(Math.sin(i)) }),
    );
    const s = run(drift).stats();
    expect(s.distanceM).toBe(0);
    expect(s.movingS).toBe(0);
    expect(s.elapsedS).toBe(169);
    expect(s.avgKph).toBeNull();
  });
  it('between the two limits nothing changes: walking pace keeps the state it had', () => {
    const slow = run([at(0, 0), ...ride(0, 0, 60, 10), ...ride(60, 600, 20, 1.5)]);
    expect(slow.stats().movingS).toBe(80);
    const pushed = run([at(0, 0), ...ride(0, 0, 10, 1.5)]);
    expect(pushed.stats().movingS).toBe(0);
  });
  it('a bike that is pushed far enough does count', () => {
    expect(run([at(0, 0), ...ride(0, 0, 60, 1.5)]).stats().distanceM).toBeGreaterThan(80);
  });
  it('a stop is not part of the moving time, and the average ignores it', () => {
    const s = run([
      at(0, 0),
      ...ride(0, 0, 100, 20),
      ...ride(100, 2000, 60, 0),
      ...ride(160, 2000, 100, 20),
    ]).stats();
    expect(s.distanceM).toBeCloseTo(4000, -1);
    expect(s.elapsedS).toBe(260);
    expect(Math.abs(s.movingS - 200)).toBeLessThanOrEqual(2);
    expect(Math.abs(s.avgKph! - 72)).toBeLessThan(1);
    expect(s.maxKph).toBeCloseTo(72, 0);
  });
});

describe('auto-stop', () => {
  const start = [at(0, 0), ...ride(0, 0, 100, 20)];
  it('three minutes are still a pause; a little more ends the recording where the bike stopped', () => {
    const e = run([...start, ...ride(100, 2000, 179, 0)]);
    expect(e.stats().phase).toBe('recording');
    run(ride(279, 2000, 4, 0), e);
    const s = e.stats();
    expect(s.phase).toBe('stopped');
    expect(s.elapsedS).toBeGreaterThanOrEqual(100);
    expect(s.elapsedS).toBeLessThanOrEqual(102);
    expect(e.stats(T0 + 900_000).elapsedS).toBe(s.elapsedS); // the clock stands
    expect(s.distanceM).toBeCloseTo(2000, -1);
  });
  it('riding on continues the same ride, without the break', () => {
    const s = run([...start, ...ride(100, 2000, 1200, 0), ...ride(1300, 2000, 100, 20)]).stats();
    expect(s.phase).toBe('recording');
    expect(s.distanceM).toBeCloseTo(4000, -1);
    expect(Math.abs(s.elapsedS - 200)).toBeLessThanOrEqual(4);
    expect(s.segments).toHaveLength(2);
  });
  it('a wobble of the GPS does not restart the three minutes', () => {
    const stand = Array.from({ length: 185 }, (_, i) =>
      at(101 + i, 2000 + 10 * Math.sin(i / 11), { speed: i % 60 === 30 ? 2.5 : 0.3 }),
    );
    expect(run([...start, ...stand]).stats().phase).toBe('stopped');
  });
  it('after an hour of standing the ride is over for good', () => {
    const e = run([...start, ...ride(100, 2000, 3700, 0)]);
    expect(e.stats().phase).toBe('finished');
    run(ride(3800, 2000, 60, 20), e);
    expect(e.stats().distanceM).toBeCloseTo(2000, -1);
  });
  it('no fix for an hour ends it too; a tunnel does not', () => {
    const e = run(start);
    e.tick(T0 + (100 + 600) * 1000);
    expect(e.stats().phase).toBe('recording');
    e.tick(T0 + (100 + 3700) * 1000);
    expect(e.stats().phase).toBe('finished');
    expect(e.stats().elapsedS).toBe(100);
  });
});

describe('gaps, pauses and bad fixes', () => {
  it('riding off with the first fix lost: the stand before it is not moving time', () => {
    // seen on the emulator: 25 s at a corner were counted as pushing the bike
    const stand = Array.from({ length: 30 }, (_, i) => at(41 + i, 800, { speed: 0 }));
    const off = ride(70, 800, 40, 15).slice(1); // the first one that arrives is 30 m away
    const s = run([at(0, 0), ...ride(0, 0, 40, 20), ...stand, ...off]).stats();
    expect(s.movingS).toBeGreaterThan(76);
    expect(s.movingS).toBeLessThan(84);
  });
  it('a gap that began while standing: only the riding part of it is moving time', () => {
    // stands at a corner, Android kills the app, the next fix comes 165 m further at 15 m/s
    const e = run([at(0, 0), ...ride(0, 0, 40, 20), at(41, 800, { speed: 0 })]);
    run([at(76, 965, { speed: 15 }), ...ride(76, 965, 29, 15)], e);
    const s = e.stats();
    expect(s.distanceM).toBeCloseTo(1400, -1);
    expect(s.gaps).toBe(1);
    expect(s.movingS).toBeGreaterThan(76);
    expect(s.movingS).toBeLessThan(84);
    expect(s.elapsedS).toBe(105);
  });
  it('a tunnel counts as a straight line and is reported as a gap', () => {
    const s = run([
      at(0, 0),
      ...ride(0, 0, 100, 20),
      at(200, 4000, { speed: 20 }),
      ...ride(200, 4000, 10, 20),
    ]).stats();
    expect(s.distanceM).toBeCloseTo(4200, -1);
    expect(s.movingS).toBe(210);
    expect(s.gaps).toBe(1);
    expect(s.gapM).toBeCloseTo(2000, -1);
    expect(s.segments).toHaveLength(2);
  });
  it('ended during a pause, or right after it: the end is the last fix before the pause', () => {
    const e = run(ride(0, 0, 100, 20));
    e.pause(T0 + 103_000);
    expect(e.stats().endedAt).toBe(T0 + 100_000);
    e.resume(T0 + 200_000); // and no new fix yet
    expect(e.stats().endedAt).toBe(T0 + 100_000);
  });

  it('a manual pause counts nothing, not even a ride on the ferry', () => {
    const e = run([at(0, 0), ...ride(0, 0, 100, 20)]);
    e.pause(T0 + 100_000);
    expect(e.stats().phase).toBe('paused');
    run(ride(100, 2000, 600, 10), e);
    e.resume(T0 + 700_000);
    run(ride(700, 8000, 100, 20), e);
    const s = e.stats();
    expect(s.distanceM).toBeCloseTo(4000, -2);
    expect(s.elapsedS).toBe(200);
    expect(s.segments).toHaveLength(2);
  });
  it('one wild fix changes nothing; a real move after lost fixes is accepted', () => {
    const good = [at(0, 0), ...ride(0, 0, 100, 20)];
    const wild = run([...good, at(101, 60_000), ...ride(101, 2020, 50, 20)]).stats();
    expect(wild.distanceM).toBeCloseTo(3020, -1);
    const moved = run([...good, ...ride(101, 60_000, 60, 20)]).stats();
    expect(moved.distanceM).toBeCloseTo(2000 + 1180, -2);
    expect(moved.segments).toHaveLength(2);
  });
  it('vague, repeated and backwards fixes are left out', () => {
    const e = run([at(0, 0), ...ride(0, 0, 100, 20)]);
    const before = e.stats();
    run([at(101, 5000, { acc: 400 }), at(100, 2300), at(50, 0), at(102, NaN)], e);
    expect(e.stats()).toEqual(before);
  });
  it('without heights there is no climb instead of a zero', () => {
    const s = run([at(0, 0), ...ride(0, 0, 200, 20)]).stats();
    expect(s.gainM).toBeNull();
    expect(s.maxAltM).toBeNull();
  });
});
