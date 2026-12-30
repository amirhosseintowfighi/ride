import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { mapSymbols, SYMBOL_SIZE, symbolSvg } from './map';

/**
 * The map in the app takes its symbols from one picture (a sprite): MapLibre can't read SVG.
 * When it differs: `pnpm --filter @ride/ui exec vitest run -u`.
 */
const DIR = fileURLToPath(new URL('../../../apps/mobile/assets/map/', import.meta.url));
const COLUMNS = 6;
const update = () =>
  (expect.getState() as unknown as { snapshotState: { _updateSnapshot: string } }).snapshotState
    ._updateSnapshot === 'all';

async function sheet(theme: 'light' | 'dark', ratio: number) {
  const px = SYMBOL_SIZE * ratio;
  const at = (i: number) => ({ x: (i % COLUMNS) * px, y: Math.floor(i / COLUMNS) * px });
  const png = await sharp({
    create: {
      width: COLUMNS * px,
      height: Math.ceil(mapSymbols.length / COLUMNS) * px,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(
      await Promise.all(
        mapSymbols.map(async (name, i) => ({
          input: await sharp(Buffer.from(symbolSvg(name, theme)), { density: 72 * ratio })
            .resize(px, px)
            .png()
            .toBuffer(),
          left: at(i).x,
          top: at(i).y,
        })),
      ),
    )
    .png({ palette: true })
    .toBuffer();
  const index = Object.fromEntries(
    mapSymbols.map((name, i) => [name, { ...at(i), width: px, height: px, pixelRatio: ratio }]),
  );
  return { png, json: JSON.stringify(index) + '\n' };
}
const raw = (png: Buffer) => sharp(png).ensureAlpha().raw().toBuffer();

// «@2x» is what every phone takes; three times the size inside, so that it stays sharp
it.each([
  ['light', '', 1],
  ['light', '@2x', 3],
  ['dark', '', 1],
  ['dark', '@2x', 3],
] as const)('the sprite in the app is up to date: %s%s', async (theme, suffix, ratio) => {
  const file = `${DIR}sprite-${theme}${suffix}`;
  const { png, json } = await sheet(theme, ratio);
  if (update()) {
    writeFileSync(`${file}.png`, png);
    writeFileSync(`${file}.json`, json);
  }
  expect(existsSync(`${file}.png`)).toBe(true);
  expect(readFileSync(`${file}.json`, 'utf8')).toBe(json);
  const [now, then] = [await raw(png), await raw(readFileSync(`${file}.png`))];
  expect(then.length).toBe(now.length);
  // another system may round an edge differently
  let off = 0;
  for (let i = 0; i < now.length; i++) off += Math.abs(now[i]! - then[i]!);
  expect(off / now.length).toBeLessThan(1);
});
