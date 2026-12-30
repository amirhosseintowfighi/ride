import { svgPath } from '@ride/shared';

export const STRIP_SIZE = [320, 96] as const;
const MARGIN = 6;
/** the heights lie under the road */
const HEIGHTS = 26;
const POINTS = 300;

function thin<T>(all: readonly T[]): T[] {
  const step = Math.ceil(all.length / POINTS);
  return all.filter((_, i) => i % step === 0 || i === all.length - 1);
}
const moved = (d: string, dx: number, dy: number) =>
  d.replace(
    /([ML])([\d.-]+) ([\d.-]+)/g,
    (_, c, x, y) => `${c}${(+x + dx).toFixed(1)} ${(+y + dy).toFixed(1)}`,
  );

/**
 * For a route without a photo: the real road, north up, and its real heights below it from right to
 * left. `line` is [longitude, latitude]; `heights` in metres, evenly spaced, null when unknown:
 * then nothing is drawn, a guess would look like a fact.
 */
export function routeStrip(
  line: readonly (readonly [number, number])[],
  heights: readonly number[] | null,
): { road: string; heights: string | null } {
  const [w, h] = STRIP_SIZE;
  const some = thin(line);
  const shrink = Math.cos(((some[0]?.[1] ?? 0) * Math.PI) / 180);
  const road = svgPath(
    some.map((p) => p[0] * shrink),
    some.map((p) => p[1]),
    w - 2 * MARGIN,
    h - HEIGHTS - 2 * MARGIN,
    true,
  );
  const up = heights && heights.length > 1 ? thin(heights) : null;
  return {
    road: moved(road, MARGIN, MARGIN),
    heights:
      up &&
      moved(
        svgPath(
          up.map((_, i) => -i),
          up,
          w,
          HEIGHTS - MARGIN,
          false,
        ),
        0,
        h - HEIGHTS + MARGIN / 2,
      ),
  };
}
