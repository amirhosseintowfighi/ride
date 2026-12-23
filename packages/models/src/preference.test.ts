import { describe, expect, it } from 'vitest';
import { rankAlternatives, type Alternative } from './index';

const alt = (id: string, over: Partial<Alternative> = {}): Alternative => ({
  id,
  durationS: 3600,
  curvatureDegPerKm: 100,
  unpavedShare: 0,
  trunkShare: 0,
  knownShare: 1,
  hasMotorway: false,
  ...over,
});
const NONE = { preferCurvy: false, avoidUnpaved: false, preferUnpaved: false, avoidTrunk: false };
const order = (alts: Alternative[], opts = {}) =>
  rankAlternatives(alts, { ...NONE, ...opts }).order;

describe('ADV ranking of alternatives', () => {
  it('without preferences the fastest comes first', () => {
    const r = rankAlternatives([alt('slow', { durationS: 5000 }), alt('fast')], NONE);
    expect(r).toMatchObject({ order: ['fast', 'slow'], applied: 'not_needed' });
  });
  it('prefer curvy picks the winding road, but not at any price', () => {
    const winding = alt('winding', { curvatureDegPerKm: 350, durationS: 4300 });
    expect(order([alt('straight'), winding], { preferCurvy: true })[0]).toBe('winding');
    expect(
      order([alt('straight'), { ...winding, durationS: 10_000 }], { preferCurvy: true })[0],
    ).toBe('straight');
  });
  it('avoid and prefer unpaved', () => {
    const gravel = alt('gravel', { unpavedShare: 0.5, durationS: 3500 });
    expect(order([gravel, alt('asphalt')], { avoidUnpaved: true })[0]).toBe('asphalt');
    expect(
      order([alt('asphalt'), { ...gravel, durationS: 4000 }], { preferUnpaved: true })[0],
    ).toBe('gravel');
  });
  it('avoid بزرگراه', () => {
    const trunk = alt('trunk', { trunkShare: 0.8, durationS: 3000 });
    expect(order([trunk, alt('road')], { avoidTrunk: true })[0]).toBe('road');
  });
  it('a route with آزادراه is dropped, whatever the preferences', () => {
    const r = rankAlternatives(
      [alt('fast', { hasMotorway: true, durationS: 100 }), alt('legal')],
      NONE,
    );
    expect(r).toMatchObject({ order: ['legal'], dropped: ['fast'] });
  });
  it('without road data a surface preference is not applied, and says so', () => {
    const r = rankAlternatives(
      [
        alt('b', { knownShare: 0.1, durationS: 4000, unpavedShare: null }),
        alt('a', { knownShare: 1, unpavedShare: 0.9 }),
      ],
      { ...NONE, avoidUnpaved: true },
    );
    expect(r).toMatchObject({ applied: 'no_road_data', order: ['a', 'b'] });
  });
  it('curves come from the line itself, so they need no road data', () => {
    const r = rankAlternatives(
      [
        alt('a', { knownShare: 0 }),
        alt('b', { knownShare: 0, curvatureDegPerKm: 400, durationS: 3700 }),
      ],
      { ...NONE, preferCurvy: true },
    );
    expect(r).toMatchObject({ applied: 'yes', order: ['b', 'a'] });
  });
  it('one part applied, one not: partly', () => {
    const r = rankAlternatives([alt('a', { knownShare: 0 }), alt('b', { knownShare: 0 })], {
      ...NONE,
      preferCurvy: true,
      avoidTrunk: true,
    });
    expect(r.applied).toBe('partly');
  });
  it('needs 80 % known road on every alternative', () => {
    const run = (knownShare: number) =>
      rankAlternatives([alt('a'), alt('b', { knownShare })], { ...NONE, avoidTrunk: true }).applied;
    expect(run(0.79)).toBe('no_road_data');
    expect(run(0.8)).toBe('yes');
  });
  it('a single route has nothing to rank: only its own data decides the wording', () => {
    expect(
      rankAlternatives([alt('a', { knownShare: 0 })], { ...NONE, avoidUnpaved: true }).applied,
    ).toBe('no_road_data');
    expect(rankAlternatives([], NONE)).toMatchObject({ order: [], dropped: [] });
  });
});
