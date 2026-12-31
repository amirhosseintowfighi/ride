import { formatNumberFa } from '@ride/shared';
import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { Txt, useTheme } from '../design/theme';

const W = 600;
const H = 160;

/** Elevation over distance. The ride starts on the right, like the text around it. */
export function ElevationChart({
  distM,
  elevationM,
  marksM = [],
}: {
  distM: readonly number[];
  elevationM: readonly number[];
  /** positions to mark, e.g. fuel stops */
  marksM?: readonly number[];
}) {
  const { c } = useTheme();
  const total = distM.at(-1) || 1;
  const min = Math.min(...elevationM);
  const max = Math.max(...elevationM);
  const x = (d: number) => W - (d / total) * W;
  // a flat road stays a flat line in the middle instead of blown-up noise
  const span = Math.max(max - min, 100);
  const y = (e: number) => H - 8 - ((e - min + (span - (max - min)) / 2) / span) * (H - 16);
  const line = distM
    .map((d, i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(elevationM[i]!).toFixed(1)}`)
    .join('');
  return (
    <View
      testID="elevation-chart"
      accessibilityRole="image"
      accessibilityLabel={`نیمرخ ارتفاع، از ${formatNumberFa(Math.round(min))} تا ${formatNumberFa(Math.round(max))} متر`}
    >
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={140} preserveAspectRatio="none">
        <Path d={`${line}L0 ${H}L${W} ${H}Z`} fill={c.accent} fillOpacity={0.16} />
        <Path d={line} stroke={c.accent} strokeWidth={3} fill="none" />
        {marksM.map((m) => (
          <Line key={m} x1={x(m)} x2={x(m)} y1={0} y2={H} stroke={c.success} strokeWidth={4} />
        ))}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt as="caption" tone="muted">
          شروع
        </Txt>
        <Txt as="caption" tone="muted">
          پایان
        </Txt>
      </View>
    </View>
  );
}
