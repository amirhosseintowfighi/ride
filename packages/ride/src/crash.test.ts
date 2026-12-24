import { describe, expect, it } from 'vitest';
import { CrashDetector } from './crash';

/** one GPS speed a second and 50 accelerometer values a second; returns the seconds with an alarm */
function run(speed: (s: number) => number | null, g: (s: number) => number, seconds = 60) {
  const d = new CrashDetector();
  const alarms: number[] = [];
  for (let i = 0; i < seconds * 50; i++) {
    const s = i / 50;
    if (i % 50 === 0) {
      const v = speed(s);
      if (v !== null) d.speed(s * 1000, v);
    }
    if (d.motion(s * 1000, g(s))) alarms.push(Math.round(s));
  }
  return alarms;
}
const hit = (at: number, size: number) => (s: number) => (s >= at && s < at + 0.04 ? size : 1);

describe('crash detection', () => {
  it('a hard hit at speed, then nothing moves: one alarm, 15 seconds later', () => {
    expect(run((s) => (s < 20 ? 15 : 0), hit(20, 6))).toEqual([35]);
  });
  it('a pothole: the ride goes on, no alarm', () => {
    expect(run(() => 15, hit(20, 6))).toEqual([]);
  });
  it('a pothole just before a traffic light, then rolling on: no alarm', () => {
    expect(run((s) => (s < 22 || s > 30 ? 12 : 0), hit(20, 6))).toEqual([]);
  });
  it('dropping the phone while standing: no alarm', () => {
    expect(run(() => 0, hit(20, 8))).toEqual([]);
  });
  it('hard braking and a rough track stay below the limit', () => {
    expect(
      run(
        (s) => (s < 20 ? 15 : 0),
        (s) => 1 + 1.8 * Math.abs(Math.sin(s * 40)),
      ),
    ).toEqual([]);
  });
  it('without GPS after the hit, the phone itself must lie still', () => {
    const lost = (s: number) => (s < 20 ? 15 : null);
    expect(run(lost, hit(20, 6))).toEqual([35]);
    const carried = (s: number) => (s < 20.04 ? hit(20, 6)(s) : 1 + 0.8 * Math.sin(s * 9));
    expect(run(lost, carried)).toEqual([]);
  });
  it('a second hit while sliding does not make a second alarm', () => {
    expect(
      run(
        (s) => (s < 20 ? 15 : 0),
        (s) => Math.max(hit(20, 6)(s), hit(21.5, 5)(s)),
      ),
    ).toHaveLength(1);
  });
});
