import { renderToStaticMarkup as html } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Contour, Icon, Illustration, RouteStrip } from './web';

it('an icon beside words is silent, one that stands alone has a name', () => {
  expect(html(<Icon name="fuel" />)).toContain('aria-hidden="true"');
  const alone = html(<Icon name="search" label="جست‌وجو" />);
  expect(alone).toContain('role="img"');
  expect(alone).toContain('aria-label="جست‌وجو"');
  expect(alone).not.toContain('aria-hidden');
});
it('drawings take the colours of the theme they stand in', () => {
  const art = html(<Illustration name="ride" />);
  expect(art).toContain('stroke="var(--ui-accent)"');
  expect(art).toContain('fill="var(--ui-bg)"');
  expect(art).not.toMatch(/"(ink|accent|paper)"/);
});
it('a drawing on a card covers with the colour of the card', () => {
  expect(html(<Illustration name="ride" on="surface" />)).toContain('fill="var(--ui-surface)"');
});
it('the contour lines never get stronger than 6 %', () => {
  expect(html(<Contour opacity={0.5} />)).toContain('opacity="0.06"');
});
it('a route strip leaves unknown heights out', () => {
  const line: [number, number][] = [
    [49.5, 37.2],
    [49.4, 37.1],
  ];
  expect(
    html(<RouteStrip line={line} heights={null} label="چالوس" />).match(/<path/g),
  ).toHaveLength(1);
  expect(
    html(<RouteStrip line={line} heights={[1, 2]} label="چالوس" />).match(/<path/g),
  ).toHaveLength(2);
});
