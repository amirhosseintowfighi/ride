import { describe, expect, it } from 'vitest';
import { simplify } from './index';

const at = (north: number, east: number) => ({
  lat: 36 + north / 111_195,
  lon: 51 + east / 90_000,
});

describe('simplify', () => {
  it('drops points on a straight, keeps both ends and every bend above the limit', () => {
    const line = [at(0, 0), at(100, 1), at(200, 0), at(300, 60), at(400, 0)];
    expect(simplify(line, 5)).toEqual([line[0], line[2], line[3], line[4]]);
    expect(simplify(line, 0.1)).toHaveLength(5);
  });

  it('keeps a loop that ends where it began', () => {
    const line = [at(0, 0), at(100, 0), at(100, 100), at(0, 0)];
    expect(simplify(line, 5)).toHaveLength(4);
  });
});
