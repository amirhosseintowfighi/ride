import { describe, expect, it } from 'vitest';
import { parseRange } from './packs';

describe('parseRange', () => {
  it('handles open, closed, suffix and clamped ranges', () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-500', 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange('bytes=50-5000', 100)).toEqual({ start: 50, end: 99 });
  });
  it('rejects unsatisfiable, multi-range and junk', () => {
    for (const h of [
      'bytes=100-',
      'bytes=9-3',
      'bytes=0-1,5-6',
      'bytes=-',
      'items=0-1',
      'bytes=-0',
    ])
      expect(parseRange(h, 100), h).toBe('bad');
  });
});
