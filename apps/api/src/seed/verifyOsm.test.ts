import { describe, expect, it } from 'vitest';
import type { OsmPlaceSeed } from './places';
import { checkSeedRow, osmCategory } from './verifyOsm';

const seed: OsmPlaceSeed = {
  osmId: 'node/1',
  categoryKey: 'fuel',
  kind: 'fuel',
  name: 'پمپ بنزین آزمون',
  nameEn: null,
  lat: 37.0,
  lon: 49.0,
  area: 'rasht',
};

describe('seed verification against the OSM API', () => {
  it('accepts a matching element, with Arabic ي/ك spellings and a few metres of drift', () => {
    const el = {
      type: 'node' as const,
      id: 1,
      lat: 37.00005,
      lon: 49.0,
      tags: { amenity: 'fuel', name: 'پمپ بنزين آزمون' },
    };
    expect(checkSeedRow(seed, el)).toEqual({ osmId: 'node/1', ok: true });
  });

  it('reports missing, deleted, renamed, recategorised and moved elements', () => {
    expect(checkSeedRow(seed, undefined)).toMatchObject({
      ok: false,
      problems: [{ kind: 'missing' }],
    });
    expect(checkSeedRow(seed, { type: 'node', id: 1, visible: false })).toMatchObject({
      problems: [{ kind: 'deleted' }],
    });
    const r = checkSeedRow(seed, {
      type: 'node',
      id: 1,
      lat: 37.01,
      lon: 49.0,
      tags: { amenity: 'hospital', name: 'بیمارستان', 'name:fa': 'بیمارستان آزمون' },
    });
    expect(r).toMatchObject({
      ok: false,
      problems: [
        { kind: 'name', osm: 'بیمارستان آزمون' },
        { kind: 'category', seed: 'fuel', osm: 'hospital' },
        { kind: 'moved' },
      ],
      corrected: { name: 'بیمارستان آزمون', categoryKey: 'hospital' },
    });
  });

  it('offers no correction when the element no longer qualifies for the seed', () => {
    const r = checkSeedRow(seed, { type: 'way', id: 1, tags: { building: 'yes' } });
    expect(r).toMatchObject({ ok: false });
    expect(r).not.toHaveProperty('corrected');
  });

  it('maps tags like data/osm/ride.lua', () => {
    expect(osmCategory({ shop: 'tyres' })).toBe('repair');
    expect(osmCategory({ healthcare: 'hospital' })).toBe('hospital');
    expect(osmCategory({ tourism: 'guest_house' })).toBe('hotel');
    expect(osmCategory({ natural: 'waterfall' })).toBe('attraction');
    expect(osmCategory({ amenity: 'clinic' })).toBeNull();
  });
});
