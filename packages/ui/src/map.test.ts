import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';
import { mapColours, mapImages, mark, OTHER_PLACE, placeCategories } from './map';

describe.each(Object.entries(mapColours))('the %s map', (_, c) => {
  it('names can be read, on land, water and every road', () => {
    expect(contrast(c.name, c.halo)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.name, c.water)).toBeGreaterThanOrEqual(4.5);
  });
  it('the shoreline stands out more than the water itself', () => {
    const flat = contrast(c.land, c.water);
    expect(contrast(c.shore, c.land)).toBeGreaterThan(Math.max(flat, 1.5));
    expect(contrast(c.shore, c.water)).toBeGreaterThan(1.4);
  });
  it('a route is seen on its casing, and one of the two on anything below', () => {
    expect(contrast(c.route, c.routeCasing)).toBeGreaterThanOrEqual(3);
    for (const below of [c.land, c.water, c.minor, c.major, c.motorway])
      expect(
        Math.max(contrast(c.route, below), contrast(c.routeCasing, below)),
      ).toBeGreaterThanOrEqual(3);
  });
  it('places stand out from the land, by the disc or by its rim', () =>
    expect(
      Math.max(contrast(mark.disc, c.land), contrast(mark.rim, c.land)),
    ).toBeGreaterThanOrEqual(3));
});

it('the symbol can be seen on its disc', () => {
  expect(contrast(mark.symbol, mark.disc)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(mark.danger, mark.disc)).toBeGreaterThanOrEqual(4.5);
});
it('every category has a drawing of its own: the colour no longer tells them apart', () => {
  const all = [...placeCategories, OTHER_PLACE].map((k) => mapImages[k]);
  expect(all).not.toContain(undefined);
  expect(new Set(all).size).toBe(all.length);
});
