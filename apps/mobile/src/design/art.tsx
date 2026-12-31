import {
  ART_SIZE,
  contour,
  CONTOUR_SIZE,
  icons,
  ICON_STROKE,
  illustrations,
  routeStrip,
  STRIP_SIZE,
  type IconName,
  type IllustrationName,
  type Shape,
  type Tone,
} from '@ride/ui';
import type { ComponentType, ReactElement } from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';
import { useTheme } from './theme';

const TAGS = {
  path: Path,
  circle: Circle,
  ellipse: Ellipse,
  rect: Rect,
  line: Line,
  polyline: Polyline,
  polygon: Polygon,
  g: G,
} as unknown as Record<Shape[0], ComponentType<Record<string, unknown>>>;

type Colours = Record<Tone, string>;
const draw = (shapes: readonly Shape[], colours: Colours): ReactElement[] =>
  shapes.map(([tag, attrs, children], i) => {
    const Tag = TAGS[tag];
    const props = Object.fromEntries(
      Object.entries(attrs).map(([k, v]) => [k, v in colours ? colours[v as Tone] : v]),
    );
    return (
      <Tag key={i} {...props}>
        {children && draw(children, colours)}
      </Tag>
    );
  });

const round = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** what a screen reader hears; nothing when words stand beside the drawing */
const named = (label?: string) =>
  label
    ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel: label } as const)
    : ({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      } as const);

export function Icon({
  name,
  size = 24,
  color,
  filled = false,
  label,
  testID,
}: {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
  label?: string;
  testID?: string;
}) {
  const { c } = useTheme();
  const ink = color ?? c.ink;
  return (
    <View {...named(label)} testID={testID}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <G stroke={ink} strokeWidth={ICON_STROKE} fill={filled ? ink : 'none'} {...round}>
          {draw(icons[name], { ink, accent: c.accent, paper: 'none' })}
        </G>
      </Svg>
    </View>
  );
}

export function Illustration({
  name,
  on = 'bg',
  label,
  style,
}: {
  name: IllustrationName;
  on?: 'bg' | 'surface';
  label?: string;
  style?: ViewStyle;
}) {
  const { c } = useTheme();
  return (
    <View {...named(label)} style={[{ aspectRatio: ART_SIZE[0] / ART_SIZE[1] }, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${ART_SIZE.join(' ')}`}>
        <G stroke={c.ink} strokeWidth={2} fill="none" {...round}>
          {draw(illustrations[name], { ink: c.ink, accent: c.accent, paper: c[on] })}
        </G>
      </Svg>
    </View>
  );
}

/** Fills its parent; behind sign-in and empty screens, never behind long text or while riding. */
export function Contour({ opacity = 0.05 }: { opacity?: number }) {
  const { c } = useTheme();
  return (
    <View {...named()} style={{ position: 'absolute', inset: 0 }} pointerEvents="none">
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${CONTOUR_SIZE.join(' ')}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <Path
          d={contour}
          fill="none"
          stroke={c.ink}
          strokeWidth={1.5}
          strokeOpacity={Math.min(opacity, 0.06)}
        />
      </Svg>
    </View>
  );
}

export function RouteStrip({
  line,
  heights,
  label,
}: {
  line: readonly (readonly [number, number])[];
  heights: readonly number[] | null;
  label: string;
}) {
  const { c } = useTheme();
  const d = routeStrip(line, heights);
  return (
    <View {...named(label)} style={{ aspectRatio: STRIP_SIZE[0] / STRIP_SIZE[1] }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${STRIP_SIZE.join(' ')}`}>
        <G fill="none" {...round}>
          {d.heights && <Path d={d.heights} stroke={c.muted} strokeWidth={1.5} />}
          <Path d={d.road} stroke={c.accent} strokeWidth={3} />
        </G>
      </Svg>
    </View>
  );
}
