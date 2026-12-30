import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';
import { mapColours, mapSymbols, placeSymbol, symbolSvg } from './map';

/** the label check on the emulator takes pixels darker than this in every channel for text */
const NEAR_BLACK = 64;
const brightest = (hex: string) =>
  Math.max(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

describe.each(Object.entries(mapColours))('%s map', (theme, m) => {
  it('town names can be read on land and water', () => {
    for (const under of [m.land, m.water, m.halo])
      expect(contrast(m.names, under)).toBeGreaterThan(7);
  });
  it('the route stands out from the land', () =>
    expect(contrast(m.route, m.land)).toBeGreaterThan(3));
  it('main roads can be followed from far away', () =>
    expect(contrast(m.majorEdge ?? m.major, m.land)).toBeGreaterThan(2.4));
  it('the coast can be seen where land and water look alike', () => {
    for (const side of [m.land, m.water])
      expect(contrast(m.shore, side)).toBeGreaterThan(contrast(m.land, m.water));
  });
  it('dots and symbols can be told from land and disc', () => {
    for (const c of [m.dot, m.dangerDot]) expect(contrast(c, m.land)).toBeGreaterThan(3);
    for (const c of [m.symbol, m.danger]) expect(contrast(c, m.disc)).toBeGreaterThan(3);
    // the disc or its ring, whichever the land doesn't swallow
    expect(Math.max(contrast(m.disc, m.land), contrast(m.ring, m.land))).toBeGreaterThan(3);
  });
  it('draws every symbol in the colours of the theme', () => {
    for (const name of mapSymbols)
      expect(symbolSvg(name, theme as keyof typeof mapColours)).not.toMatch(/undefined|"accent"/);
  });
});

it('nothing but names is near black by day, or the label check would count it', () => {
  const { names, ...rest } = mapColours.light;
  expect(brightest(names)).toBeLessThan(NEAR_BLACK);
  // a route is not on the screens where labels are counted
  for (const c of [rest.disc, rest.ring, rest.dot, rest.shore, rest.border])
    expect(brightest(c)).toBeGreaterThan(NEAR_BLACK + 10);
});

describe('place symbols', () => {
  it('follow the icon of the category, with a tick when verified', () => {
    expect(placeSymbol('fuel', false)).toBe('place-fuel');
    expect(placeSymbol('fuel', true)).toBe('place-fuel-verified');
    expect(symbolSvg('place-fuel', 'dark')).not.toBe(symbolSvg('place-fuel-verified', 'dark'));
  });
  it('a category that staff add later gets the plain pin', () => {
    for (const icon of ['camera', 'constructor', '', undefined])
      expect(placeSymbol(icon, false)).toBe('place-pin');
  });
  it('only the hospital wears red', () => {
    const { danger } = mapColours.dark;
    expect(
      mapSymbols.filter((n) => n.startsWith('place-') && symbolSvg(n, 'dark').includes(danger)),
    ).toEqual(['place-hospital', 'place-hospital-verified']);
  });
});
