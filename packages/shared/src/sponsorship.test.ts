import { describe, expect, it } from 'vitest';
import { addDays, pickSponsored } from './sponsorship';

const ids = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
const all = () => true;
const map = { maxPerAnswer: 3 };
const list = { maxPerAnswer: 3, maxInTop3: 1 };

describe('pickSponsored', () => {
  it('keeps to the cap, whatever the order of the answer', () => {
    const a = pickSponsored(ids, all, map, '2026-12-27');
    expect(a.size).toBe(3);
    expect(pickSponsored([...ids].reverse(), all, map, '2026-12-27')).toEqual(a);
    expect(pickSponsored(ids, all, { maxPerAnswer: 0 }, '2026-12-27').size).toBe(0);
    expect(pickSponsored(ids.slice(0, 2), all, map, '2026-12-27').size).toBe(2);
    expect(pickSponsored(ids, (id) => id === ids[4], map, '2026-12-27')).toEqual(new Set([ids[4]]));
  });
  it('marks at most one of the first three of a list, and still three in all', () => {
    for (let d = 0; d < 60; d++) {
      const on = addDays('2026-01-01', d);
      const shown = pickSponsored(ids, all, list, on);
      expect(shown.size).toBe(3);
      expect(ids.slice(0, 3).filter((id) => shown.has(id)).length).toBeLessThanOrEqual(1);
      // only the first three are sponsored: one is marked, and they take turns
      expect(pickSponsored(ids.slice(0, 3), all, list, on).size).toBe(1);
    }
    const turns = Array.from(
      { length: 60 },
      (_, d) => [...pickSponsored(ids.slice(0, 3), all, list, addDays('2026-01-01', d))][0],
    );
    expect(new Set(turns).size).toBe(3);
    // the place counts, not the sponsor: the first three may be ordinary results
    expect(pickSponsored(ids, (id) => ids.indexOf(id) > 2, list, '2026-12-27').size).toBe(3);
  });
  it('gives everybody about the same number of days', () => {
    const n = new Map(ids.map((id) => [id, 0]));
    for (let d = 0; d < 300; d++)
      for (const id of pickSponsored(ids, all, map, addDays('2026-01-01', d)))
        n.set(id, n.get(id)! + 1);
    for (const days of n.values()) {
      expect(days).toBeGreaterThan(55); // 90 on average
      expect(days).toBeLessThan(125);
    }
  });
});
