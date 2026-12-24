import { describe, expect, it } from 'vitest';
import { Announcer, bucketsFor, nowDistanceM } from './announcer';
import { navRoute, type ManeuverInput } from './route';
import { road, type XY } from './testRide';

const kph = (v: number) => v / 3.6;
/** everything said between two distances, a fix a second */
function along(a: Announcer, fromM: number, toM: number, speed: number, everyS = 1) {
  const out: { m: number; text: string }[] = [];
  for (let m = fromM; m <= toM; m += kph(speed) * everyS)
    out.push(...a.update(m, kph(speed)).map((x) => ({ m: Math.round(m), text: x.text })));
  return out;
}
const texts = (xs: { text: string }[]) => xs.map((x) => x.text);
const make = (corners: XY[], types?: (Partial<ManeuverInput> | null)[]) =>
  new Announcer(navRoute(road(corners, types)));
/** right turn after `d` metres, then `after` metres to the destination */
const turnAt = (d: number, after = 2500) =>
  make([
    [0, 0],
    [0, d],
    [after, d],
  ]);

describe('when to speak', () => {
  it('highway: 2 km, 500 m, and at the turn', () => {
    const said = along(turnAt(2900), 0, 2950, 100);
    expect(texts(said)).toEqual(
      [
        'دو کیلومتر دیگر، به راست بپیچید',
        'پانصد متر دیگر، به راست بپیچید',
        'به راست بپیچید',
        'دو کیلومتر دیگر، به مقصد می‌رسید',
      ].slice(0, said.length),
    );
    expect(said.length).toBeGreaterThanOrEqual(3);
    // four seconds before it: 111 m
    expect(2900 - said[2]!.m).toBeLessThanOrEqual(112);
    expect(2900 - said[2]!.m).toBeGreaterThan(80);
  });
  it('country road: 1 km, 200 m, turn', () => {
    expect(texts(along(turnAt(2500), 0, 2490, 60))).toEqual([
      'یک کیلومتر دیگر، به راست بپیچید',
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
    ]);
  });
  it('in town: 500 m, 200 m, turn', () => {
    expect(texts(along(turnAt(2500), 0, 2490, 30))).toEqual([
      'پانصد متر دیگر، به راست بپیچید',
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
    ]);
  });
  it.each([
    [0, 30],
    [27, 30],
    [54, 60],
    [100, 111],
    [140, 120],
  ])('at %s km/h the last words come %s m before', (v, m) =>
    expect(nowDistanceM(kph(v))).toBeCloseTo(m, 0),
  );
  it('distances are chosen by speed', () => {
    expect([30, 40, 79, 80].map((v) => bucketsFor(kph(v)))).toEqual([
      [200, 500],
      [200, 1000],
      [200, 1000],
      [500, 2000],
    ]);
  });
});

describe('never untrue, never twice', () => {
  it('starting 350 m before a turn does not say 500 m', () => {
    expect(texts(along(turnAt(350), 0, 340, 30))).toEqual([
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
    ]);
  });
  it('every spoken distance is true to a quarter, at any speed and start', () => {
    const value: Record<string, number> = { دو: 2000, یک: 1000, پانصد: 500, دویست: 200 };
    for (const speed of [15, 35, 45, 70, 85, 120])
      for (const d of [180, 460, 700, 990, 1600, 1990, 2900])
        for (const s of along(turnAt(d), 0, d, speed)) {
          const said = /^(\S+) (?:کیلو)?متر دیگر/.exec(s.text)?.[1];
          if (!said) continue;
          const left = d - s.m;
          expect(left, `${speed} km/h, ${d} m: ${s.text}`).toBeLessThanOrEqual(value[said]! + 1);
          expect(left).toBeGreaterThanOrEqual(value[said]! * 0.75 - 1);
        }
  });
  it('braking and speeding up again does not repeat or add a close second warning', () => {
    const a = turnAt(2900);
    const said = [
      ...along(a, 0, 1900, 100), // 2 km
      ...along(a, 1930, 2360, 50), // 1 km
      ...along(a, 2375, 2500, 100), // 500 m
      ...along(a, 2520, 2890, 50),
    ];
    expect(texts(said)).toEqual([
      'دو کیلومتر دیگر، به راست بپیچید',
      'یک کیلومتر دیگر، به راست بپیچید',
      'پانصد متر دیگر، به راست بپیچید',
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
    ]);
  });
  it('GPS wobbling back and forth over a limit says it once', () => {
    const a = turnAt(2500);
    const out = [2290, 2301, 2297, 2302, 2299, 2303].flatMap((m) => a.update(m, kph(60)));
    expect(out.map((o) => o.text)).toEqual(['دویست متر دیگر، به راست بپیچید']);
  });
  it('fixes 5 s apart still get the turn itself, and nothing late', () => {
    const said = along(turnAt(2500), 0, 2490, 100, 5);
    expect(texts(said).at(-1)).toBe('به راست بپیچید');
    expect(new Set(texts(said)).size).toBe(said.length);
  });
  it('a gap over the turn drops it silently and goes on with the next one', () => {
    const a = make([
      [0, 0],
      [0, 1000],
      [1500, 1000],
      [1500, 3000],
    ]);
    a.update(700, kph(60));
    expect(a.next()!.arrow).toBe('right');
    // nothing about the missed right turn
    expect(texts(a.update(1600, kph(60)))).toEqual(['یک کیلومتر دیگر، به چپ بپیچید']);
    expect(a.next()!.arrow).toBe('left');
    expect(texts(a.update(2320, kph(60)))).toEqual(['دویست متر دیگر، به چپ بپیچید']);
  });
});

describe('order', () => {
  it('speaks about one turn at a time, in the order of the road', () => {
    const a = make([
      [0, 0],
      [0, 800],
      [800, 800],
      [800, 1600],
      [1600, 1600],
    ]);
    expect(texts(along(a, 0, 2390, 40))).toEqual([
      'یک کیلومتر دیگر، به راست بپیچید',
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
      'یک کیلومتر دیگر، به چپ بپیچید',
      'دویست متر دیگر، به چپ بپیچید',
      'به چپ بپیچید',
      'یک کیلومتر دیگر، به راست بپیچید',
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
    ]);
  });
  it('two turns close together are said as one, and the second again at its own corner', () => {
    const a = make([
      [0, 0],
      [0, 1000],
      [120, 1000],
      [120, 3000],
    ]);
    expect(texts(along(a, 500, 1300, 50))).toEqual([
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید و بعد به چپ بپیچید',
      'به چپ بپیچید',
    ]);
  });
  it('a destination right after a turn is announced as coming, not as reached', () => {
    const a = make([
      [0, 0],
      [0, 1000],
      [100, 1000],
    ]);
    expect(texts(along(a, 900, 990, 50))).toEqual(['به راست بپیچید و بعد به مقصد می‌رسید']);
    expect(texts(along(a, 1016, 1100, 50))).toEqual([]); // the session says «رسیدید»
  });
  it('a stop is reached at the stop, not 100 m before', () => {
    const a = make(
      [
        [0, 0],
        [0, 2000],
        [10, 4000],
      ],
      [{ type: 'waypoint' }],
    );
    const said = along(a, 1700, 2000, 100);
    expect(texts(said)).toEqual(['به توقف رسیدید']);
    expect(2000 - said[0]!.m).toBeLessThanOrEqual(30);
  });
});

describe('long stretches', () => {
  it('says once how far there is nothing to do', () => {
    expect(texts(along(turnAt(107_000), 0, 100_000, 100))).toEqual(['صد و هفت کیلومتر ادامه دهید']);
    expect(texts(along(turnAt(2990), 0, 600, 60))).toEqual([]);
  });
  it('roads that just go on, change name or bend need no words', () => {
    const a = make(
      [
        [0, 0],
        [0, 1000],
        [300, 2000],
        [300, 2900],
      ],
      [{ type: 'continue' }, { turnDeg: -17 }],
    );
    expect(a.upcoming.map((u) => u.arrow)).toEqual(['arrive']);
  });
  it('a route with nothing in it stays silent', () => {
    const r = navRoute({
      ...road([
        [0, 0],
        [0, 900],
      ]),
      maneuvers: [],
    });
    const a = new Announcer(r);
    expect(a.next()).toBeNull();
    expect(texts(along(a, 0, 900, 50))).toEqual([]);
  });
});
