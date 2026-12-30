import { createElement, type SVGProps } from 'react';
import { contour, CONTOUR_SIZE } from './contour';
import { icons, ICON_STROKE, type IconName } from './icons';
import { ART_SIZE, illustrations, type IllustrationName } from './illustrations';
import type { Shape, Tone } from './shape';
import { routeStrip, STRIP_SIZE } from './strip';

/** Drawings for the web and the admin, as inline SVG. They need the variables of theme.css. */

type Colours = Record<Tone, string>;
type Svg = Omit<SVGProps<SVGSVGElement>, 'children' | 'viewBox'>;

const draw = (shapes: readonly Shape[], colours: Colours) =>
  shapes.map(([tag, attrs, children], i): React.ReactElement => {
    const props = Object.fromEntries(
      Object.entries(attrs).map(([k, v]) => [k, v in colours ? colours[v as Tone] : v]),
    );
    return createElement(tag, { key: i, ...props }, children && draw(children, colours));
  });

const frame = {
  fill: 'none',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;
const named = (label?: string) =>
  label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };

/** In the colour of the text around it. Give a `label` only when no words stand beside it. */
export function Icon({
  name,
  size = 24,
  label,
  ...svg
}: { name: IconName; size?: number; label?: string } & Svg) {
  const c = 'currentColor';
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      {...frame}
      stroke={c}
      strokeWidth={ICON_STROKE}
      {...named(label)}
      {...svg}
    >
      {draw(icons[name], { ink: c, accent: 'var(--ui-accent)', paper: 'none' })}
    </svg>
  );
}

export function Illustration({
  name,
  on = 'bg',
  label,
  ...svg
}: { name: IllustrationName; on?: 'bg' | 'surface'; label?: string } & Svg) {
  const ink = 'var(--ui-ink)';
  return (
    <svg
      viewBox={`0 0 ${ART_SIZE.join(' ')}`}
      {...frame}
      stroke={ink}
      strokeWidth={2}
      {...named(label)}
      {...svg}
    >
      {draw(illustrations[name], { ink, accent: 'var(--ui-accent)', paper: `var(--ui-${on})` })}
    </svg>
  );
}

/** The motif behind heroes and empty states. */
export function Contour({ opacity = 0.05, ...svg }: { opacity?: number } & Svg) {
  return (
    <svg
      viewBox={`0 0 ${CONTOUR_SIZE.join(' ')}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      {...svg}
      opacity={Math.min(opacity, 0.06)}
    >
      <path d={contour} fill="none" stroke="var(--ui-ink)" strokeWidth={1.5} />
    </svg>
  );
}

export function RouteStrip({
  line,
  heights,
  label,
  ...svg
}: {
  line: readonly (readonly [number, number])[];
  heights: readonly number[] | null;
  label: string;
} & Svg) {
  const d = routeStrip(line, heights);
  return (
    <svg viewBox={`0 0 ${STRIP_SIZE.join(' ')}`} {...frame} {...named(label)} {...svg}>
      {d.heights && <path d={d.heights} stroke="var(--ui-muted)" strokeWidth={1.5} />}
      <path d={d.road} stroke="var(--ui-accent)" strokeWidth={3} />
    </svg>
  );
}
