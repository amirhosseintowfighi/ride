import { bearingDeg, headingDelta, haversineM } from '@ride/geo';
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/replay.json';
import { Motion } from './motion';
import type { ManeuverInput, RouteInput } from './route';
import { NavSession } from './session';
import type { LatLon } from '@ride/shared';

const point = ([lat, lon]: number[]): LatLon => ({ lat: lat!, lon: lon! });

/** what the mock routing answers: straight lines */
function straight(waypoints: LatLon[]): RouteInput {
  const maneuvers: ManeuverInput[] = [];
  let d = 0;
  waypoints.forEach((location, i) => {
    if (i) d += haversineM(waypoints[i - 1]!, location);
    const next = waypoints[i + 1];
    if (!i) maneuvers.push({ type: 'depart', location, distanceFromStartM: 0 });
    else if (!next) maneuvers.push({ type: 'arrive', location, distanceFromStartM: d });
    else {
      const turnDeg = headingDelta(
        bearingDeg(waypoints[i - 1]!, location),
        bearingDeg(location, next),
      );
      if (Math.abs(turnDeg) >= 30)
        maneuvers.push({ type: 'turn', turnDeg, location, distanceFromStartM: d });
    }
  });
  return {
    geometry: waypoints.map((p): [number, number] => [p.lon, p.lat]),
    distanceM: d,
    waypoints,
    maneuvers,
    profile: { distM: [0, d], etaS: [0, d / 10] },
  };
}

/** `answerS`: how long the routing service takes; `bare`: a phone that reports only positions */
function replay(
  track: number[][],
  online: boolean,
  answerS = 1,
  bare = false,
  clock: (i: number) => number | null = (i) => i * 1000, // null: this fix never arrives
) {
  const s = new NavSession(straight(fixture.waypoints.map(point)));
  const motion = new Motion();
  const said: string[][] = [];
  let answer: { at: number; id: number; waypoints: LatLon[] } | null = null;
  track.forEach((p, i) => {
    const t = clock(i);
    if (t === null) return;
    if (answer && t >= answer.at) {
      said.push(...s.rerouted(answer.id, straight(answer.waypoints)).say.map((a) => a.clips));
      answer = null;
    }
    const prev = track[i - 1];
    const speedMps = !prev || String(prev) === String(p) ? 0 : fixture.speedMps;
    const fix = motion.add({
      ...point(p),
      t,
      speedMps: bare ? null : speedMps,
      headingDeg: bare || !speedMps ? null : bearingDeg(point(prev!), point(p)),
      accuracyM: 5,
    });
    const o = s.update(fix, online);
    said.push(...o.say.map((a) => a.clips));
    if (o.reroute) answer = { at: t + answerS * 1000, ...o.reroute };
  });
  return { said, state: s.state };
}

describe('the ride the emulator replays', () => {
  it.each([
    [1, false],
    [4, false],
    [1, true],
  ])('online, answer after %s s, only positions: %s', (answerS, bare) => {
    const { said, state } = replay(fixture.online.track, true, answerS, bare);
    expect(said).toEqual(fixture.online.say);
    expect(state.phase).toBe('arrived');
  });
  it.each([false, true])('offline, only positions: %s', (bare) => {
    const { said, state } = replay(fixture.offline.track, false, 1, bare);
    expect(said).toEqual(fixture.offline.say);
    expect(state.phase).toBe('on_route');
  });

  // A real phone's fixes come a little early, late or not at all. A line that hangs on one second
  // would make the emulator run fail by chance.
  const uneven = [0, 40, -30, 60, 10, -20, 35];
  it.each<[string, (i: number, n: number) => number | null]>([
    ['uneven', (i) => i * 1000 + uneven[i % 7]!],
    ['uneven the other way', (i) => i * 1000 - uneven[i % 7]!],
    ['slowly drifting later', (i) => i * 1010],
    ['every seventh missing', (i) => (i % 7 === 3 ? null : i * 1000)],
    ['the last two missing', (i, n) => (i >= n - 2 ? null : i * 1000)],
  ])('says the same when fixes are %s', (_, clock) => {
    for (const leg of [fixture.online, fixture.offline]) {
      const { said } = replay(leg.track, leg === fixture.online, 1, false, (i) =>
        clock(i, leg.track.length),
      );
      expect(said).toEqual(leg.say);
    }
  });

  // Seen on the emulator: the replay ran a few seconds late when a hint about the way back was due.
  it.each([1, 2])('offline, %s fixes lost whenever a hint is due', (lost) => {
    const { track, say } = fixture.offline;
    const hintsAt = (clock: (i: number) => number | null) =>
      track.flatMap((_, i) => {
        const until = (n: number) =>
          replay(track.slice(0, n), false, 1, false, clock).said.filter((c) =>
            /^route-/.test(c[0]!),
          ).length;
        return clock(i) !== null && until(i + 1) > until(i) ? [i] : [];
      });
    const gone = new Set<number>();
    const clock = (i: number) => (gone.has(i) ? null : i * 1000);
    for (let n = 0; n < 3; n++) {
      const due = hintsAt(clock)[n]!;
      for (let k = 0; k < lost; k++) gone.add(due + k);
    }
    expect(replay(track, false, 1, false, clock).said).toEqual(say);
  });
});
