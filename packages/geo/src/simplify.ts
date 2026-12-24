import type { LatLon } from '@ride/shared';

/** Douglas-Peucker; `m` is the largest distance a dropped point may have */
export function simplify(line: LatLon[], m: number): LatLon[] {
  const keep = new Set([0, line.length - 1]);
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const [a, b] = [line[i]!, line[j]!];
    const k = Math.cos((a.lat * Math.PI) / 180);
    const [bx, by] = [(b.lon - a.lon) * k, b.lat - a.lat];
    let [worst, at] = [0, -1];
    for (let n = i + 1; n < j; n++) {
      const p = line[n]!;
      const [px, py] = [(p.lon - a.lon) * k, p.lat - a.lat];
      const f = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1)));
      const d = Math.hypot(px - f * bx, py - f * by) * 111_195;
      if (d > worst) [worst, at] = [d, n];
    }
    if (worst > m) {
      keep.add(at);
      stack.push([i, at], [at, j]);
    }
  }
  return line.filter((_, i) => keep.has(i));
}
