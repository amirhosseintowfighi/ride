import { existsSync } from 'node:fs';
import { join } from 'node:path';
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

describe('map style', () => {
  const style = mapStyle('/data/x.pmtiles');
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
});
