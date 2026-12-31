import type { SavedRide } from '@ride/ride';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../design/theme';

const W = 320;
const H = 200;
const PAD = 14;

/** The shape of the ride, true to scale, with north up. */
export function trackPaths(lines: SavedRide['lines']) {
  const all = lines.flat();
  const lons = all.map((p) => p[0]);
  const lats = all.map((p) => p[1]);
  const [w, e] = [Math.min(...lons), Math.max(...lons)];
  const [s, n] = [Math.min(...lats), Math.max(...lats)];
  const shrink = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const scale = Math.min(
    (W - 2 * PAD) / Math.max((e - w) * shrink, 1e-5),
    (H - 2 * PAD) / Math.max(n - s, 1e-5),
  );
  const x = (lon: number) => W / 2 + (lon - (w + e) / 2) * shrink * scale;
  const y = (lat: number) => H / 2 - (lat - (s + n) / 2) * scale;
  const at = (p: [number, number]): [number, number] => [x(p[0]), y(p[1])];
  return {
    paths: lines.map((l) =>
      l
        .map(at)
        .map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`)
        .join(''),
    ),
    start: at(all[0]!),
    end: at(all.at(-1)!),
  };
}

export function Track({ lines, height }: { lines: SavedRide['lines']; height: number }) {
  const { c } = useTheme();
  if (!lines.some((l) => l.length)) return null;
  const { paths, start, end } = trackPaths(lines);
  // a small one keeps its stroke: the drawing is scaled down with it
  const thick = 3 * (H / height);
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={height} importantForAccessibility="no">
      {paths.map((d, i) => (
        <Path
          key={i}
          d={d}
          stroke={c.accent}
          strokeWidth={thick}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <Circle cx={start[0]} cy={start[1]} r={thick * 1.6} fill={c.success} />
      <Circle cx={end[0]} cy={end[1]} r={thick * 1.6} fill={c.ink} />
    </Svg>
  );
}
