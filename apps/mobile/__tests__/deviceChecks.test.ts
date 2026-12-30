import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapColours, mapSymbols } from '@ride/ui';
import { mapStyle } from '../src/map/style';
import { fontCheck, mapCheck, rtlCheck } from '../src/spike/deviceChecks';

describe('device check verdicts', () => {
  it('RTL needs both the flag and a mirrored row', () => {
    expect(rtlCheck(true, 300, 200).ok).toBe(true);
    expect(rtlCheck(true, 0, 80).ok).toBe(false);
    expect(rtlCheck(false, 300, 200).ok).toBe(false);
  });
  it('a font that measures like the fallback is not loaded', () => {
    expect(fontCheck(210, 190).ok).toBe(true);
    expect(fontCheck(190, 190).ok).toBe(false);
    expect(fontCheck(0, 190).ok).toBe(false);
  });
  it('the map needs roads and at least one Persian label', () => {
    expect(mapCheck(['قزوین', 'Qazvin'], 3)).toMatchObject({ ok: true });
    expect(mapCheck(['Qazvin'], 3).ok).toBe(false);
    expect(mapCheck(['قزوین'], 0).ok).toBe(false);
  });
});

describe.each(['light', 'dark'] as const)('map style, %s', (theme) => {
  const style = mapStyle('/data/x.pmtiles', theme);
  const paint = (id: string) => style.layers.find((l) => l.id === id)?.paint;
  it('loads nothing over the network', () => {
    expect(JSON.stringify(style)).not.toMatch(/https?:/);
    expect(style.sources.basemap).toMatchObject({ url: 'pmtiles://file:///data/x.pmtiles' });
  });
  it('only uses bundled fonts', () => {
    const stacks = style.layers.flatMap((l) =>
      l.type === 'symbol' ? (l.layout?.['text-font'] as string[]) : [],
    );
    expect(stacks.length).toBeGreaterThan(0);
    for (const s of stacks)
      for (const range of ['1536-1791', '64256-64511', '65024-65279'])
        expect(existsSync(join(__dirname, `../assets/map/glyphs/${s}/${range}.pbf`))).toBe(true);
  });
  it('takes its symbols from the bundled sprite', () => {
    expect(style.sprite).toBe(`asset://map/sprite-${theme}`);
    const index = readFileSync(join(__dirname, `../assets/map/sprite-${theme}@2x.json`), 'utf8');
    expect(Object.keys(JSON.parse(index) as object)).toEqual([...mapSymbols]);
  });
  it('takes its colours from the design', () => {
    const m = mapColours[theme];
    expect(paint('background')).toMatchObject({ 'background-color': m.bg });
    expect(paint('earth')).toMatchObject({ 'fill-color': m.land });
    expect(paint('water')).toMatchObject({ 'fill-color': m.water });
    expect(paint('shore')).toMatchObject({ 'line-color': m.shore });
    expect(paint('roads-minor')).toMatchObject({ 'line-color': m.minor });
    expect(paint('roads-major')).toMatchObject({ 'line-color': m.major });
    expect(paint('roads-highway')).toMatchObject({ 'line-color': m.motorway });
    expect(paint('boundaries')).toMatchObject({ 'line-color': m.border });
    expect(paint('places')).toMatchObject({ 'text-color': m.names, 'text-halo-color': m.halo });
  });
  it('the coast is the outline of the water areas', () => {
    const [water, shore] = ['water', 'shore'].map((id) => style.layers.find((l) => l.id === id)!);
    expect(shore).toMatchObject({ type: 'line', 'source-layer': 'water' });
    expect('filter' in shore! && shore.filter).toEqual('filter' in water! && water.filter);
  });
  it('white roads have an edge below them, and only they', () => {
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf('roads-major-edge')).toBe(
      theme === 'light' ? ids.indexOf('roads-major') - 1 : -1,
    );
  });
});
