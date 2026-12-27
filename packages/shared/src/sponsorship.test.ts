import { describe, expect, it } from 'vitest';
import { addDays, pickSponsored } from './sponsorship';

const ids = Array.from({ length: 10 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);

describe('pickSponsored', () => {
  it('keeps to the cap, whatever the order of the answer', () => {
    const a = pickSponsored(ids, 3, '2026-12-27');
    expect(a.size).toBe(3);
    expect(pickSponsored([...ids].reverse(), 3, '2026-12-27')).toEqual(a);
    expect(pickSponsored(ids, 0, '2026-12-27').size).toBe(0);
    expect(pickSponsored(ids.slice(0, 2), 3, '2026-12-27').size).toBe(2);
  });
  it('gives everybody about the same number of days', () => {
    const n = new Map(ids.map((id) => [id, 0]));
    for (let d = 0; d < 300; d++)
      for (const id of pickSponsored(ids, 3, addDays('2026-01-01', d))) n.set(id, n.get(id)! + 1);
    for (const days of n.values()) {
      expect(days).toBeGreaterThan(55); // 90 on average
      expect(days).toBeLessThan(125);
    }
  });
});
