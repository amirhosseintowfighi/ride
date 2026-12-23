import { IRAN_BBOX } from '@ride/shared';
import { describe, expect, it } from 'vitest';
import { OSM_PLACE_SEED } from './places';

describe('OSM place seed', () => {
  it('has ≥ 50 rows, each a distinct OSM element inside Iran, with a name', () => {
    expect(OSM_PLACE_SEED.length).toBeGreaterThanOrEqual(50);
    expect(new Set(OSM_PLACE_SEED.map((p) => p.osmId)).size).toBe(OSM_PLACE_SEED.length);
    for (const p of OSM_PLACE_SEED) {
      expect(p.osmId).toMatch(/^(node|way|relation)\/[1-9]\d{0,12}$/);
      expect(p.name.trim()).not.toBe('');
      expect(p.lat).toBeGreaterThan(IRAN_BBOX.minLat);
      expect(p.lat).toBeLessThan(IRAN_BBOX.maxLat);
      expect(p.lon).toBeGreaterThan(IRAN_BBOX.minLon);
      expect(p.lon).toBeLessThan(IRAN_BBOX.maxLon);
    }
  });
  it('covers the rider-critical categories', () => {
    const cats = new Set(OSM_PLACE_SEED.map((p) => p.categoryKey));
    for (const c of ['fuel', 'hospital', 'repair']) expect(cats).toContain(c);
  });
});
