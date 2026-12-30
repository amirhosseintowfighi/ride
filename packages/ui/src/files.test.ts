import { expect, it } from 'vitest';
import { contour, CONTOUR_SIZE } from './contour';
import { themeCss } from './css';
import { ICON_STROKE, icons } from './icons';
import { ART_SIZE, illustrations } from './illustrations';
import { svgText } from './shape';
import { themes } from './tokens';

// Files made from this package. When one differs: `pnpm --filter @ride/ui exec vitest run -u`.
const svg = '../../../docs/design/svg';
const { ink, accent, bg: paper } = themes.dark;
const colours = { ink, accent, paper };

it('the CSS says what the tokens say', () =>
  expect(themeCss()).toMatchFileSnapshot('../theme.css'));
it('the drawings lie in docs/design/svg', async () => {
  expect(Object.keys(illustrations)).toHaveLength(12);
  for (const [name, shapes] of Object.entries(illustrations))
    await expect(svgText(shapes, ART_SIZE, 2, colours)).toMatchFileSnapshot(`${svg}/${name}.svg`);
  await expect(svgText([['path', { d: contour }]], CONTOUR_SIZE, 1.5, colours)).toMatchFileSnapshot(
    `${svg}/contour.svg`,
  );
});
it('every icon is a drawing of its own', async () => {
  const all = Object.values(icons).map((s) => JSON.stringify(s));
  expect(new Set(all).size).toBe(all.length);
  // one sheet instead of a file for each
  const shapes = Object.values(icons).map(
    (s, i) =>
      [
        'g',
        { transform: `translate(${(i % 12) * 40 + 8} ${Math.floor(i / 12) * 40 + 8})` },
        s,
      ] as const,
  );
  await expect(
    svgText(shapes, [480, Math.ceil(all.length / 12) * 40], ICON_STROKE, colours),
  ).toMatchFileSnapshot(`${svg}/icons.svg`);
});
