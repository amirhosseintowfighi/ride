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
function replay(track: number[][], online: boolean, answerS = 1, bare = false) {
  const s = new NavSession(straight(fixture.waypoints.map(point)));
  const motion = new Motion();
  const said: string[][] = [];
  let answer: { at: number; id: number; waypoints: LatLon[] } | null = null;
  track.forEach((p, i) => {
    const t = i * 1000;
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
});
