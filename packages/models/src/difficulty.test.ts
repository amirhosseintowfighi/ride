import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_CURVES,
  DIFFICULTY_WEIGHTS,
  difficulty,
  seasonRisk,
  type DifficultyInput,
} from './index';

const EASY: DifficultyInput = {
  distanceKm: 40,
  elevationGainM: 100,
  maxGradePct: 2,
  curvatureDegPerKm: 20,
  unpavedShare: 0,
  maxAltitudeM: 1200,
  remotenessKm: 5,
  month: 5,
  weatherRisk: null,
};
const HARD: DifficultyInput = {
  distanceKm: 450,
  elevationGainM: 6000,
  maxGradePct: 16,
  curvatureDegPerKm: 600,
  unpavedShare: 1,
  maxAltitudeM: 3500,
  remotenessKm: 80,
  month: 1,
  weatherRisk: 1,
};
const score = (over: Partial<DifficultyInput> = {}, base = EASY) =>
  difficulty({ ...base, ...over }).raw;

describe('difficulty score', () => {
  it('weights add up to one', () => {
    expect(Object.values(DIFFICULTY_WEIGHTS).reduce((a, b) => a + b)).toBeCloseTo(1);
  });

  it('stays on 1–10 in halves', () => {
    expect(difficulty(EASY).score).toBeLessThanOrEqual(2);
    expect(difficulty(HARD).score).toBe(10);
    const zero = difficulty({
      ...EASY,
      distanceKm: 0,
      elevationGainM: 0,
      maxGradePct: 0,
      curvatureDegPerKm: 0,
      maxAltitudeM: 0,
      remotenessKm: 0,
      month: 5,
    });
    expect(zero.score).toBe(1);
    for (let share = 0; share <= 1; share += 0.07)
      expect((difficulty({ ...EASY, unpavedShare: share }).score * 2) % 1).toBe(0);
  });

  // what a rider would say about these; the numbers are typical shapes, not measured routes
  it.each<[string, Partial<DifficultyInput>, number, number]>([
    ['a short flat ride on asphalt', {}, 1, 2],
    [
      'a long straight desert road',
      { distanceKm: 400, remotenessKm: 45, curvatureDegPerKm: 10 },
      2.5,
      5,
    ],
    [
      'a paved mountain pass',
      {
        distanceKm: 160,
        elevationGainM: 2600,
        maxGradePct: 8,
        curvatureDegPerKm: 280,
        maxAltitudeM: 2700,
        remotenessKm: 12,
      },
      4,
      6.5,
    ],
    [
      'the same pass in January',
      {
        distanceKm: 160,
        elevationGainM: 2600,
        maxGradePct: 8,
        curvatureDegPerKm: 280,
        maxAltitudeM: 2700,
        remotenessKm: 12,
        month: 1,
      },
      5,
      7.5,
    ],
    [
      'a full day of remote mountain gravel',
      {
        distanceKm: 180,
        elevationGainM: 3200,
        maxGradePct: 13,
        curvatureDegPerKm: 400,
        unpavedShare: 0.9,
        maxAltitudeM: 2900,
        remotenessKm: 35,
      },
      7.5,
      9.5,
    ],
  ])('%s', (_, over, lo, hi) => {
    const { score: s } = difficulty({ ...EASY, ...over });
    expect(s).toBeGreaterThanOrEqual(lo);
    expect(s).toBeLessThanOrEqual(hi);
  });

  const factors: [keyof DifficultyInput, number[]][] = [
    ['distanceKm', [0, 50, 100, 200, 300, 500, 900]],
    ['elevationGainM', [0, 300, 1000, 2500, 5000, 9000]],
    ['maxGradePct', [0, 3, 6, 9, 12, 15, 25]],
    ['curvatureDegPerKm', [0, 50, 150, 300, 500, 900]],
    ['unpavedShare', [0, 0.05, 0.2, 0.5, 0.8, 1]],
    ['maxAltitudeM', [0, 1000, 1500, 2500, 3300, 4500]],
    ['remotenessKm', [0, 10, 25, 50, 100]],
    ['weatherRisk', [0, 0.3, 0.6, 1]],
  ];
  it.each(factors)('more %s never makes a route easier', (key, values) => {
    for (const base of [EASY, { ...HARD, unpavedShare: 0.3, weatherRisk: 0.2, month: 5 }]) {
      const s = values.map((v) => difficulty({ ...base, [key]: v }).raw);
      expect(s).toEqual([...s].sort((a, b) => a - b));
      expect(s.at(-1)).toBeGreaterThan(s[0]!);
    }
  });

  it('one brutal feature is not averaged away', () => {
    const { breakdown } = difficulty({ ...EASY, unpavedShare: 1 });
    const mean = breakdown.reduce((sum, f) => sum + f.weight * (f.sub ?? 0), 0);
    expect(score({ unpavedShare: 1 })).toBeGreaterThan(1 + 9 * mean + 1);
  });

  it('explains itself: eight factors with value, sub-score and weight', () => {
    const { breakdown } = difficulty(HARD);
    expect(breakdown.map((f) => f.key)).toEqual(Object.keys(DIFFICULTY_WEIGHTS));
    expect(breakdown).toHaveLength(8);
    for (const f of breakdown) {
      expect(f.sub).toBeGreaterThanOrEqual(0);
      expect(f.sub).toBeLessThanOrEqual(1);
    }
    expect(breakdown.find((f) => f.key === 'distance')).toMatchObject({ value: 450 });
  });

  it('every curve starts at 0, ends at 1 and never falls', () => {
    for (const curve of Object.values(DIFFICULTY_CURVES)) {
      expect(curve[0]![1]).toBe(0);
      expect(curve.at(-1)![1]).toBe(1);
      curve.forEach(([x, y], i) => {
        if (i === 0) return;
        expect(x).toBeGreaterThan(curve[i - 1]![0]);
        expect(y).toBeGreaterThanOrEqual(curve[i - 1]![1]);
      });
    }
  });

  it('missing data is left out and named, never counted as easy', () => {
    const hardButUnknownSurface = difficulty({ ...HARD, unpavedShare: null });
    expect(hardButUnknownSurface.unknown).toEqual(['unpaved']);
    expect(hardButUnknownSurface.breakdown.find((f) => f.key === 'unpaved')!.sub).toBeNull();
    expect(hardButUnknownSurface.score).toBe(10); // still as hard as the rest says
    const all = difficulty({
      ...EASY,
      elevationGainM: null,
      maxGradePct: null,
      unpavedShare: null,
      maxAltitudeM: null,
      remotenessKm: null,
    });
    expect(all.unknown).toEqual([
      'elevation',
      'grade',
      'unpaved',
      'altitude',
      'remoteness',
      'season',
    ]);
    expect(all.score).toBeGreaterThanOrEqual(1);
    expect(difficulty(EASY).unknown).toEqual([]);
  });
});

describe('season risk', () => {
  it('winter on a high pass is the worst, summer there is fine', () => {
    expect(seasonRisk(1, 2800)).toBe(1);
    expect(seasonRisk(7, 2800)).toBeLessThan(0.2);
  });
  it('winter gets worse with altitude; every month has a value', () => {
    for (const month of [12, 1, 2, 3])
      expect(seasonRisk(month, 2500)).toBeGreaterThan(seasonRisk(month, 300));
    for (let m = 1; m <= 12; m++)
      for (const h of [0, 700, 1500, 2300, 4000]) {
        expect(seasonRisk(m, h)).toBeGreaterThanOrEqual(0);
        expect(seasonRisk(m, h)).toBeLessThanOrEqual(1);
      }
  });
  it('spring and autumn lie between', () => {
    for (const m of [4, 11]) {
      expect(seasonRisk(m, 2500)).toBeGreaterThan(seasonRisk(7, 2500));
      expect(seasonRisk(m, 2500)).toBeLessThan(seasonRisk(1, 2500));
    }
  });
  it('low land in high summer is risky because of heat', () => {
    expect(seasonRisk(7, 100)).toBeGreaterThan(seasonRisk(7, 1500));
    expect(seasonRisk(7, 100)).toBeGreaterThan(seasonRisk(4, 100));
  });
  it('a bad forecast beats a good season, a good forecast does not erase winter', () => {
    const july = { ...EASY, month: 7, maxAltitudeM: 1500 };
    expect(score({ weatherRisk: 0.9 }, july)).toBeGreaterThan(score({ weatherRisk: null }, july));
    const january = { ...EASY, month: 1, maxAltitudeM: 2800 };
    expect(score({ weatherRisk: 0 }, january)).toBe(score({ weatherRisk: null }, january));
  });
});
