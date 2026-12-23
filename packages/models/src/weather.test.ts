import { describe, expect, it } from 'vitest';
import {
  headwindMs,
  rideScore,
  weatherAlerts,
  weatherRisk,
  weatherSamplePoints,
  worstSegments,
  type WeatherAt,
} from './index';

const FAIR: WeatherAt = {
  atM: 0,
  tempC: 18,
  precipMm: 0,
  precipProbPct: 5,
  windKph: 10,
  gustKph: 18,
  visibilityM: 20_000,
};
const UNKNOWN: WeatherAt = {
  atM: 0,
  tempC: null,
  precipMm: null,
  precipProbPct: null,
  windKph: null,
  gustKph: null,
  visibilityM: null,
};
const line = (km: number, kph: number) => {
  const distM = Array.from({ length: km + 1 }, (_, i) => i * 1000);
  return { distM, etaS: distM.map((d) => d / (kph / 3.6)) };
};

describe('where to sample', () => {
  const gaps = (km: number, kph: number) => {
    const { distM, etaS } = line(km, kph);
    const s = weatherSamplePoints(distM, etaS);
    return {
      s,
      km: s.slice(1).map((p, i) => (p.atM - s[i]!.atM) / 1000),
      min: s.slice(1).map((p, i) => (p.etaS - s[i]!.etaS) / 60),
    };
  };
  it('fast road: every 10 km', () => {
    const g = gaps(100, 100);
    expect(g.s).toHaveLength(11);
    expect(Math.max(...g.km)).toBeLessThanOrEqual(10.001);
  });
  it('slow road: every 15 minutes', () => {
    const g = gaps(50, 20); // 2.5 h
    expect(g.s).toHaveLength(11);
    expect(Math.max(...g.min)).toBeLessThanOrEqual(15.01);
  });
  it('mixed speeds keep both limits', () => {
    const distM = Array.from({ length: 101 }, (_, i) => i * 1000);
    const etaS = distM.map((_, i) => (i <= 50 ? i * 36 : 50 * 36 + (i - 50) * 180));
    const s = weatherSamplePoints(distM, etaS);
    s.slice(1).forEach((p, i) => {
      expect(p.atM - s[i]!.atM).toBeLessThanOrEqual(10_001);
      expect(p.etaS - s[i]!.etaS).toBeLessThanOrEqual(901);
    });
  });
  it('always has the start and the end', () => {
    const { s } = gaps(37, 60);
    expect(s[0]).toEqual({ atM: 0, etaS: 0 });
    expect(s.at(-1)!.atM).toBe(37_000);
    expect(weatherSamplePoints([0, 500], [0, 60])).toHaveLength(2);
    expect(weatherSamplePoints([0], [0])).toEqual([{ atM: 0, etaS: 0 }]);
  });
  it('never more than 60 points, still evenly spread', () => {
    const g = gaps(2000, 80);
    expect(g.s).toHaveLength(60);
    expect(Math.max(...g.km) / Math.min(...g.km)).toBeLessThan(1.05);
  });
});

describe('head wind', () => {
  it.each([
    ['north wind, riding north', 0, 0, 10],
    ['north wind, riding south', 180, 0, -10],
    ['cross wind', 90, 0, 0],
    ['wind from 330°, riding 30°', 30, 330, 5],
  ])('%s', (_, heading, from, expected) => {
    expect(headwindMs(36, from, heading)).toBeCloseTo(expected);
  });
  it('unknown wind is no wind for the estimate', () => {
    expect(headwindMs(null, 0, 0)).toBe(0);
    expect(headwindMs(36, null, 0)).toBe(0);
  });
});

describe('alerts', () => {
  const kinds = (over: Partial<WeatherAt>) =>
    weatherAlerts([{ ...FAIR, ...over }]).map((a) => a.kind);
  it('nothing in fair weather', () => expect(kinds({})).toEqual([]));
  it.each<[string, Partial<WeatherAt>, Partial<WeatherAt>, string]>([
    ['gusts', { gustKph: 49.9 }, { gustKph: 50 }, 'gust'],
    ['rain chance', { precipProbPct: 59 }, { precipProbPct: 60 }, 'rain'],
    ['ice', { tempC: 3.1 }, { tempC: 3 }, 'ice'],
    ['fog', { visibilityM: 1000 }, { visibilityM: 999 }, 'fog'],
    ['heat', { tempC: 39.9 }, { tempC: 40 }, 'heat'],
  ])('%s: threshold is exact', (_, below, at, kind) => {
    expect(kinds(below)).toEqual([]);
    expect(kinds(at)).toEqual([kind]);
  });
  it('several at once', () => {
    expect(
      kinds({ tempC: 2, precipProbPct: 90, precipMm: 6, gustKph: 80, visibilityM: 600 }).sort(),
    ).toEqual(['fog', 'gust', 'ice', 'rain']);
  });
  it('neighbouring points become one stretch with the worst value', () => {
    const at = (km: number, gustKph: number) => ({ ...FAIR, atM: km * 1000, gustKph });
    const alerts = weatherAlerts([at(0, 20), at(10, 55), at(20, 70), at(30, 20), at(40, 52)]);
    expect(alerts).toEqual([
      { kind: 'gust', fromM: 10_000, toM: 20_000, worst: 70 },
      { kind: 'gust', fromM: 40_000, toM: 40_000, worst: 52 },
    ]);
  });
  it('the worst cold is the lowest, the worst fog the thickest', () => {
    const alerts = weatherAlerts([
      { ...FAIR, atM: 0, tempC: 2, visibilityM: 900 },
      { ...FAIR, atM: 1, tempC: -4, visibilityM: 200 },
    ]);
    expect(alerts.find((a) => a.kind === 'ice')!.worst).toBe(-4);
    expect(alerts.find((a) => a.kind === 'fog')!.worst).toBe(200);
  });
  it('unknown values raise nothing', () => {
    expect(weatherAlerts([UNKNOWN])).toEqual([]);
  });
});

describe('risk, worst segments, score', () => {
  const storm: WeatherAt = {
    ...FAIR,
    tempC: 2,
    precipMm: 6,
    precipProbPct: 90,
    windKph: 45,
    gustKph: 80,
    visibilityM: 600,
  };
  it('risk is 0 in fair weather, 1 in a storm, null when unknown', () => {
    expect(weatherRisk(FAIR)).toBe(0);
    expect(weatherRisk(storm)).toBe(1);
    expect(weatherRisk(UNKNOWN)).toBeNull();
  });
  it('risk rises with each value', () => {
    for (const over of [
      { gustKph: 60 },
      { precipProbPct: 80 },
      { tempC: 1 },
      { tempC: 43 },
      { visibilityM: 400 },
    ])
      expect(weatherRisk({ ...FAIR, ...over })).toBeGreaterThan(0);
    expect(weatherRisk({ ...FAIR, gustKph: 75 })).toBeGreaterThan(
      weatherRisk({ ...FAIR, gustKph: 55 })!,
    );
  });
  it('partly known weather uses what is known', () => {
    expect(weatherRisk({ ...UNKNOWN, gustKph: 80 })).toBe(1);
  });
  it('the three worst points, worst first; fair ones are not "worst"', () => {
    const w = [10, 60, 20, 80, 55, 65].map((gustKph, i) => ({ ...FAIR, atM: i, gustKph }));
    expect(worstSegments(w).map((x) => x.atM)).toEqual([3, 5, 1]);
    expect(worstSegments([FAIR, FAIR])).toEqual([]);
  });
  it('score: 100 for a fair day, near 0 in a storm', () => {
    expect(rideScore([FAIR])).toEqual({ score: 100, reasons: [], knownShare: 1 });
    expect(rideScore([storm])!.score).toBeLessThan(20);
  });
  it('every lost point has a reason and the reasons add up', () => {
    const r = rideScore([
      { ...FAIR, gustKph: 62 },
      { ...FAIR, precipProbPct: 70 },
    ])!;
    expect(r.reasons.map((x) => x.kind).sort()).toEqual(['gust', 'rain']);
    expect(r.score).toBe(100 - r.reasons.reduce((s, x) => s + x.points, 0));
  });
  it('never below zero', () => {
    const r = rideScore([{ ...storm, gustKph: 200, tempC: -30, visibilityM: 0 }])!;
    expect(r.score).toBeGreaterThanOrEqual(0);
  });
  it('no forecast: no score instead of a guess; a partial one says how much is known', () => {
    expect(rideScore([UNKNOWN])).toBeNull();
    expect(rideScore([])).toBeNull();
    expect(rideScore([FAIR, UNKNOWN])!.knownShare).toBe(0.5);
  });
});
