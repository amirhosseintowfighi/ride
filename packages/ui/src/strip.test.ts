import { expect, it } from 'vitest';
import { STRIP_SIZE, routeStrip } from './strip';

const road: [number, number][] = [
  [49.5, 37.2],
  [49.4, 37.1],
  [49.3, 37.2],
];
const numbers = (d: string) => d.match(/-?[\d.]+/g)!.map(Number);

it('draws the road itself, inside the strip and without stretching it', () => {
  const { road: d } = routeStrip(road, null);
  const n = numbers(d);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...xs)).toBeLessThanOrEqual(STRIP_SIZE[0]);
  expect(Math.max(...ys)).toBeLessThanOrEqual(STRIP_SIZE[1]);
  // 0.2° of longitude at 37° north is 1.6 times 0.1° of latitude
  const wide = Math.max(...xs) - Math.min(...xs);
  expect(wide / (Math.max(...ys) - Math.min(...ys))).toBeCloseTo(1.6, 1);
  // east is right, north is up
  expect(xs[0]).toBeGreaterThan(xs[2]!);
  expect(ys[0]).toBeLessThan(ys[1]!);
});
it('draws no heights when there are none', () => {
  expect(routeStrip(road, null).heights).toBeNull();
  expect(routeStrip(road, []).heights).toBeNull();
});
it('runs the heights from right to left, like the text', () => {
  const n = numbers(routeStrip(road, [0, 500, 1000]).heights!);
  expect(n[0]).toBe(STRIP_SIZE[0]);
  expect(n[1]).toBeGreaterThan(n[5]!); // starts low
});
it('stays small for a long road', () => {
  const long = Array.from({ length: 5000 }, (_, i): [number, number] => [50 + i / 5000, 36]);
  expect(routeStrip(long, null).road.length).toBeLessThan(6000);
});
