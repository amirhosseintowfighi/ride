/** SVG path of values scaled into a box; y grows downwards. */
export function svgPath(
  xs: readonly number[],
  ys: readonly number[],
  w: number,
  h: number,
  square: boolean,
) {
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sx = w / Math.max(x1 - x0, 1e-9);
  const sy = h / Math.max(y1 - y0, 1e-9);
  const [kx, ky] = square ? [Math.min(sx, sy), Math.min(sx, sy)] : [sx, sy];
  const [dx, dy] = [(w - (x1 - x0) * kx) / 2, (h - (y1 - y0) * ky) / 2];
  return xs
    .map(
      (x, i) =>
        `${i ? 'L' : 'M'}${(dx + (x - x0) * kx).toFixed(1)} ${(h - dy - (ys[i]! - y0) * ky).toFixed(1)}`,
    )
    .join('');
}
