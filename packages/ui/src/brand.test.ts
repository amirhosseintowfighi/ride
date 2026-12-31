import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { brand } from './brand';
import { expectPicture } from './pictures.testing';

/** When one differs: `pnpm --filter @ride/ui exec vitest run -u`. */
const file = (name: string) =>
  fileURLToPath(new URL(`../../../apps/mobile/assets/${name}.png`, import.meta.url));
const png = (svg: string, px: number) =>
  sharp(Buffer.from(svg), { density: 400 }).resize(px, px).png({ palette: true }).toBuffer();

it.each([
  ['icon', 'icon', 1024],
  ['android-icon-background', 'background', 432],
  ['android-icon-foreground', 'foreground', 432],
  ['android-icon-monochrome', 'monochrome', 432],
  ['splash-icon', 'splash', 960],
  ['favicon', 'icon', 48],
] as const)('%s.png is up to date', async (name, part, px) =>
  expectPicture(file(name), await png(brand[part], px)),
);

it('the summit is where every launcher shows it', () => {
  // round launchers cut at 36 dp from the middle
  const [, x, y] = /<circle cx="(\d+)" cy="(\d+)" r="6"/.exec(brand.foreground)!;
  expect(Math.hypot(Number(x) - 54, Number(y) - 54) + 6).toBeLessThan(33);
});
