import { describe, expect, it } from 'vitest';
import type { Announcement } from './announcer';
import type { Fix, RouteInput } from './route';
import { NavSession, type NavOutput, type RerouteRequest } from './session';
import { at, ride, road, type XY } from './testRide';

/** north 3 km, east 2 km, north 2 km */
const ROUTE = road([
  [0, 0],
  [0, 3000],
  [2000, 3000],
  [2000, 5000],
]);
interface Log {
  said: string[];
  phases: string[];
  asked: RerouteRequest[];
  last: NavOutput;
  dropped: ((a: Announcement) => boolean)[];
}
function play(
  s: NavSession,
  fixes: Iterable<Fix>,
  online: boolean | ((t: number) => boolean) = true,
) {
  const log: Log = { said: [], phases: [], asked: [], dropped: [], last: s.tick(0) };
  for (const f of fixes) {
    const o = s.update(f, typeof online === 'function' ? online(f.t) : online);
    log.last = o;
    log.said.push(...o.say.map((a) => a.text));
    if (o.drop) log.dropped.push(o.drop);
    if (o.state.phase !== log.phases.at(-1)) log.phases.push(o.state.phase);
    if (o.reroute) log.asked.push(o.reroute);
  }
  return log;
}
const lastT = (fixes: Fix[]) => fixes.at(-1)!.t;
const P = (...p: XY[]) => p;

describe('a ride that follows the plan', () => {
  const s = new NavSession(ROUTE);
  const r = play(s, ride(P([0, 0], [0, 3000], [2000, 3000], [2000, 5000]), 60));
  it('says exactly this, in this order', () => {
    expect(r.said).toEqual([
      'مسیریابی شروع شد',
      'سه کیلومتر ادامه دهید',
      'یک کیلومتر دیگر، به راست بپیچید',
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
      'یک کیلومتر دیگر، به چپ بپیچید',
      'دویست متر دیگر، به چپ بپیچید',
      'به چپ بپیچید',
      'یک کیلومتر دیگر، به مقصد می‌رسید',
      'دویست متر دیگر، به مقصد می‌رسید',
      'به مقصد رسیدید',
    ]);
  });
  it('ends at the destination and then stays quiet', () => {
    expect(r.phases).toEqual(['on_route', 'arrived']);
    expect(r.asked).toEqual([]);
    expect(r.last.state).toMatchObject({ remainingM: 0, remainingS: 0, next: null });
    expect(play(s, ride(P([2000, 5000], [2000, 9000]), 60, { t: 900_000 })).said).toEqual([]);
    expect(s.tick(10_000_000).say).toEqual([]);
  });
});

it('shows the next turn, how far it is, and what is left', () => {
  const s = new NavSession(ROUTE);
  const { state } = play(s, ride(P([8, 0], [8, 1000]), 60)).last;
  expect(state.next).toMatchObject({ arrow: 'right' });
  expect(state.next!.inM).toBeGreaterThan(1995);
  expect(state.next!.inM).toBeLessThan(2030);
  expect(state.remainingM).toBeCloseTo(state.next!.inM + 4000, -2);
  expect(state.remainingS).toBeCloseTo(state.remainingM / 20, 0);
  expect(state.shown!.lon).toBeCloseTo(at(0, 0).lon, 5); // on the road, not beside it
  expect(state.headingDeg).toBeCloseTo(0, 3);
});

describe('leaving the route, online', () => {
  /** misses the right turn and rides on north */
  const missed = [...ride(P([0, 2500], [0, 3400]), 60)];
  const fresh = road([
    [0, 3400],
    [0, 4000],
    [2000, 4000],
    [2000, 5000],
  ]);

  it('says so, asks once for a new route from here, and follows it', () => {
    const s = new NavSession(ROUTE);
    const r = play(s, missed);
    expect(r.said.slice(-2)).toEqual(['از مسیر خارج شدید', 'مسیر جدید حساب می‌شود']);
    expect(r.phases).toEqual(['on_route', 'rerouting']);
    expect(r.asked).toHaveLength(1);
    const { id, waypoints } = r.asked[0]!;
    expect(waypoints).toHaveLength(2);
    expect(waypoints[1]).toEqual(ROUTE.waypoints.at(-1));
    // within 5–7 s of being 40 m past the corner
    const y = ((waypoints[0]!.lat - 36) * Math.PI * 6_371_008.8) / 180;
    expect(y).toBeGreaterThan(3040 + 80);
    expect(y).toBeLessThan(3040 + 130);

    const done = s.rerouted(id, fresh);
    expect(done.say.map((a) => a.text)).toEqual(['مسیر جدید آماده است']);
    expect(done.state).toMatchObject({ phase: 'on_route', back: null });
    const after = play(
      s,
      ride(P([0, 3420], [0, 4000], [2000, 4000], [2000, 5000]), 60, { t: 60_000 }),
    );
    expect(after.said).toEqual([
      'دویست متر دیگر، به راست بپیچید',
      'به راست بپیچید',
      'یک کیلومتر دیگر، به چپ بپیچید',
      'دویست متر دیگر، به چپ بپیچید',
      'به چپ بپیچید',
      'یک کیلومتر دیگر، به مقصد می‌رسید',
      'دویست متر دیگر، به مقصد می‌رسید',
      'به مقصد رسیدید',
    ]);
  });

  it('cancels every line about the missed turn', () => {
    const r = play(new NavSession(ROUTE), missed);
    const about = (topic: string, priority: number) =>
      r.dropped.some((d) => d({ topic, priority, clips: [], text: '' }));
    expect(about('maneuver-1', 1)).toBe(true);
    expect(about('maneuver-1', 3)).toBe(true);
  });

  it('back on the route before the answer: the answer is ignored', () => {
    const s = new NavSession(ROUTE);
    const r = play(s, missed);
    const back = play(s, ride(P([200, 3000], [500, 3000]), 50, { t: lastT(missed) + 1000 }));
    expect(back.said[0]).toBe('به مسیر برگشتید');
    expect(back.last.state.phase).toBe('on_route');
    const late = s.rerouted(r.asked[0]!.id, fresh);
    expect(late.say).toEqual([]);
    expect(s.route.lengthM).toBeCloseTo(7000, -1);
  });

  it('a failure is said once; it retries later and later, and shows the way back meanwhile', () => {
    const s = new NavSession(ROUTE);
    const first = play(s, missed);
    let id = first.asked[0]!.id;
    let t = lastT(missed);
    expect(s.rerouteFailed(id, t).say.map((a) => a.text)).toEqual(['مسیر جدید پیدا نشد']);
    const gaps: number[] = [];
    const said: string[] = [];
    for (let y = 3400; gaps.length < 4 && y < 20_000; y += 15) {
      t += 1000;
      const o = s.update({ ...at(0, y), t, speedMps: 15, headingDeg: 0, accuracyM: 5 }, true);
      said.push(...o.say.map((a) => a.text));
      if (!o.reroute) continue;
      gaps.push(t);
      id = o.reroute.id;
      expect(s.rerouteFailed(id, t).say).toEqual([]);
    }
    const starts = [lastT(missed), ...gaps];
    expect(gaps.map((g, i) => (g - starts[i]!) / 1000)).toEqual([15, 30, 60, 120]);
    expect(said[0]).toMatch(/^مسیر پشت سر شماست، /);
    expect(said).not.toContain('مسیر جدید حساب می‌شود');
  });

  it('keeps the stops ahead and forgets the ones already visited', () => {
    const stops = [at(0, 0), at(0, 1000), at(1000, 3000), at(2000, 5000)];
    const s = new NavSession({ ...ROUTE, waypoints: stops });
    const r = play(s, ride(P([0, 0], [0, 2000], [600, 2000]), 60));
    expect(r.asked[0]!.waypoints.slice(1)).toEqual(stops.slice(2));
  });
});

describe('leaving the route, offline', () => {
  it('says plainly that there is no new route, then the way back, every half minute', () => {
    const s = new NavSession(ROUTE);
    const r = play(s, ride(P([0, 2000], [0, 2500], [1500, 2500]), 60), false);
    const off = r.said.slice(r.said.indexOf('از مسیر خارج شدید'));
    expect(off.slice(0, 2)).toEqual(['از مسیر خارج شدید', 'مسیریابی جدید آفلاین در دسترس نیست']);
    expect(off[2]).toMatch(/^مسیر پشت سر شماست، (صد|صد و پنجاه) متر$/);
    expect(off.filter((x) => x === 'مسیریابی جدید آفلاین در دسترس نیست')).toHaveLength(1);
    expect(off.filter((x) => x.startsWith('مسیر ')).length).toBeGreaterThanOrEqual(2);
    expect(r.asked).toEqual([]);
    expect(r.last.state).toMatchObject({ phase: 'off_route', offline: true, next: null });
  });

  it('points to the closest part of the route, seen from the way the rider faces', () => {
    const s = new NavSession(ROUTE);
    // parallel to the second leg, 400 m south of it, eastwards: the route is on the left
    const r = play(s, ride(P([0, 2400], [0, 2600], [1400, 2600]), 60), false);
    const { back } = r.last.state;
    expect(back!.distanceM).toBeCloseTo(400, -1);
    expect(back!.turnDeg).toBeCloseTo(-90, -1);
    expect(r.said.at(-1)).toBe('مسیر سمت چپ شماست، چهارصد متر');
  });

  it('goes on with the plan where the rider comes back', () => {
    const s = new NavSession(ROUTE);
    const r = play(
      s,
      ride(P([0, 2400], [0, 2600], [1400, 2600], [1400, 3000], [1960, 3000]), 50),
      false,
    );
    const back = r.said.indexOf('به مسیر برگشتید');
    expect(back).toBeGreaterThan(0);
    expect(r.said.slice(back)).toEqual([
      'به مسیر برگشتید',
      'دویست متر دیگر، به چپ بپیچید',
      'به چپ بپیچید',
    ]);
    expect(r.phases).toEqual(['on_route', 'off_route', 'on_route']);
  });

  it('asks for the new route by itself once there is a network', () => {
    const s = new NavSession(ROUTE);
    const r = play(s, ride(P([0, 2400], [0, 2600], [1500, 2600]), 60), (t) => t > 60_000);
    expect(r.asked).toHaveLength(1);
    expect(r.said.at(-1)).toBe('مسیر جدید حساب می‌شود');
    expect(r.last.state).toMatchObject({ phase: 'rerouting', offline: false });
  });

  it('losing the network while waiting for the route is said too', () => {
    const s = new NavSession(ROUTE);
    const r = play(s, ride(P([0, 2400], [0, 2600], [1500, 2600]), 60), (t) => t < 25_000);
    expect(r.asked).toHaveLength(1);
    expect(r.said).toContain('مسیریابی جدید آفلاین در دسترس نیست');
    expect(s.rerouted(r.asked[0]!.id, ROUTE).say).toEqual([]); // too late
  });
});

it('the network is found to be gone only when asking for a route: explained as offline', () => {
  const s = new NavSession(ROUTE);
  const r = play(s, ride(P([0, 2500], [0, 3200]), 60));
  expect(s.rerouteFailed(r.asked[0]!.id, 60_000, true).say).toEqual([]);
  const after = play(s, ride(P([0, 3220], [0, 3500]), 60, { t: 61_000 }), false);
  expect(after.said[0]).toBe('مسیریابی جدید آفلاین در دسترس نیست');
  // and it asks again as soon as there is a network
  expect(play(s, ride(P([0, 3520], [0, 3560]), 60, { t: 90_000 })).asked).toHaveLength(1);
});

describe('starting', () => {
  it('beside the route: silent while standing, a way there once moving away', () => {
    const s = new NavSession(ROUTE);
    const parked = Array.from({ length: 60 }, (_, i): Fix => ({
      ...at(300, 0),
      t: i * 1000,
      speedMps: 0,
      headingDeg: null,
      accuracyM: 8,
    }));
    const r = play(s, parked, false);
    expect(r.said).toEqual([]);
    expect(r.last.state).toMatchObject({ phase: 'off_route', back: { turnDeg: null } });
    const go = play(s, ride(P([300, 0], [300, 400]), 40, { t: 61_000 }), false);
    expect(go.said.slice(0, 2)).toEqual([
      'به طرف مسیر بروید',
      'مسیریابی جدید آفلاین در دسترس نیست',
    ]);
    expect(go.said).not.toContain('از مسیر خارج شدید');
  });
  it('in the middle of the route: goes on from there', () => {
    const r = play(new NavSession(ROUTE), ride(P([1000, 3000], [1900, 3000]), 50));
    expect(r.said).toEqual([
      'مسیریابی شروع شد',
      'یک کیلومتر دیگر، به چپ بپیچید',
      'دویست متر دیگر، به چپ بپیچید',
    ]);
  });
  it('against the route: says so', () => {
    const r = play(new NavSession(ROUTE), ride(P([0, 2000], [0, 1700]), 60), false);
    expect(r.said).toContain('خلاف جهت مسیر می‌روید');
  });
});

describe('GPS', () => {
  it('a lost signal is said once, and so is its return', () => {
    const s = new NavSession(ROUTE);
    play(s, ride(P([0, 0], [0, 100]), 60));
    const t = 6000;
    expect(s.tick(t + 9000).say).toEqual([]);
    const lost = [s.tick(t + 11_000), s.tick(t + 12_000)];
    expect(lost.flatMap((o) => o.say.map((a) => a.text))).toEqual(['موقعیت شما پیدا نیست']);
    expect(lost[1]!.state.gpsLost).toBe(true);
    const back = play(s, ride(P([0, 400], [0, 450]), 60, { t: t + 20_000 }));
    expect(back.said).toEqual(['موقعیت شما پیدا شد']);
    expect(back.last.state.gpsLost).toBe(false);
  });
  it('before the first fix nothing is lost yet', () => {
    expect(new NavSession(ROUTE).tick(1e9).say).toEqual([]);
  });
  it('a uselessly vague fix changes nothing', () => {
    const s = new NavSession(ROUTE);
    const r = play(s, ride(P([900, 0], [900, 900]), 60, { accuracyM: 150 }));
    expect(r.said).toEqual([]);
    expect(r.last.state.phase).toBe('locating');
  });
  it('a stray fix far away moves nothing', () => {
    const s = new NavSession(ROUTE);
    play(s, ride(P([0, 0], [0, 1000]), 60));
    const before = s.state;
    const f: Fix = { ...at(1500, 3010), t: 61_000, speedMps: 15, headingDeg: 0, accuracyM: 5 };
    s.update({ ...f, ...at(1000, 4000) }, true);
    expect(s.state).toMatchObject({ alongM: before.alongM, phase: 'on_route' });
  });
});

it('a hairpin road is followed leg by leg', () => {
  const zigzag: XY[] = [[0, 0]];
  for (let i = 0; i < 8; i++) {
    const y = i % 2 ? 0 : 600;
    zigzag.push([i * 35, y], [(i + 1) * 35, y]);
  }
  const input: RouteInput = { ...road(zigzag), maneuvers: road(zigzag).maneuvers.slice(-1) };
  const s = new NavSession(input);
  let last = 0;
  // 12 m of steady error towards the next leg
  for (const f of ride(
    zigzag.map(([x, y]): XY => [x + 12, y]),
    35,
  )) {
    const { state } = s.update(f, true);
    if (state.phase === 'arrived') break;
    expect(state.phase).toBe('on_route');
    expect(state.alongM).toBeGreaterThan(last - 30);
    expect(state.alongM).toBeLessThan(last + 60);
    last = state.alongM;
  }
  expect(last).toBeGreaterThan(4500);
});
