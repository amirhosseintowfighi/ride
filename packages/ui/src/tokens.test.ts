import { describe, expect, it } from 'vitest';
import { composite, contrast } from './contrast';
import { glass, scrim, themes, type Theme } from './tokens';

const on = (t: Theme) => [t.bg, t.surface];
const low = (fg: string, backs: string[]) =>
  Math.min(...backs.map((b) => contrast(composite(b, fg), b)));

it('counts like WCAG', () => {
  expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  expect(composite('#FFFFFF', 'rgba(0,0,0,0.5)')).toBe('#808080');
});

describe.each(Object.entries(themes))('%s', (_, t) => {
  it.each(['ink', 'muted', 'accentText', 'success', 'warning', 'danger', 'info'] as const)(
    '%s can be read',
    (k) => expect(low(t[k], on(t))).toBeGreaterThanOrEqual(4.5),
  );
  it('text on fills can be read', () => {
    expect(contrast(t.accentInk, t.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.dangerInk, t.danger)).toBeGreaterThanOrEqual(4.5);
  });
  it('icons and the edges of controls can be seen', () => {
    expect(low(t.accent, on(t))).toBeGreaterThanOrEqual(3);
    expect(low(t.controlLine, on(t))).toBeGreaterThanOrEqual(3);
  });
});

/** Blur can only bring colours closer together, so the worst single colour is the limit. */
describe('text on glass, whatever lies behind', () => {
  const anything = ['#000000', '#FFFFFF', '#FFB020', '#B86A00', '#808080'];
  const behind = (fill: string, over?: string) =>
    anything.map((b) => (over ? composite(b, over, fill) : composite(b, fill)));

  it('over a photo with a scrim', () => {
    expect(low(themes.dark.ink, behind(glass.dark.fill, scrim.dark))).toBeGreaterThan(4.5);
    expect(low(themes.light.ink, behind(glass.light.fill, scrim.light))).toBeGreaterThan(4.5);
  });
  it('over the live map', () => {
    expect(low(themes.dark.ink, behind(glass.hud.fill))).toBeGreaterThan(4.5);
    expect(low(themes.ride.muted, behind(glass.hud.fill))).toBeGreaterThan(4.5);
    expect(low(themes.light.ink, behind(glass.mapLight.fill))).toBeGreaterThan(4.5);
  });
  it('without blur', () => {
    for (const g of [glass.dark, glass.hud])
      expect(low(themes.dark.ink, behind(g.solid))).toBeGreaterThan(4.5);
    for (const g of [glass.light, glass.mapLight])
      expect(low(themes.light.ink, behind(g.solid))).toBeGreaterThan(4.5);
  });
  it('faint text is not for glass: the reason of the rule', () => {
    expect(low(themes.dark.muted, behind(glass.hud.fill))).toBeLessThan(4.5);
  });
});
