import type { SavedRide } from '@ride/ride';
import { formatJalaliDate, formatNumberFa, t } from '@ride/shared';
import type { Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, fonts } from '../theme';
import { durationFa } from '../trips/format';
import { kmExactFa } from './format';
import type { ViewElement } from './share';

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

/** The picture to share. Drawn from the ride alone, without a map, so it also works offline. */
export function RideCard({ ride, ref }: { ride: SavedRide; ref?: Ref<ViewElement> }) {
  const { paths, start, end } = trackPaths(ride.lines);
  const facts = [
    ['مسافت', kmExactFa(ride.distanceM)],
    ['زمان حرکت', durationFa(ride.movingS)],
    ...(ride.avgKph !== null
      ? [['میانگین', `${formatNumberFa(ride.avgKph)} کیلومتر بر ساعت`]]
      : []),
    ...(ride.gainM !== null ? [['مجموع صعود', `${formatNumberFa(ride.gainM)} متر`]] : []),
  ] as const;
  return (
    // collapsable: Android would otherwise drop the view that is photographed
    <View ref={ref} collapsable={false} style={styles.card} testID="ride-card">
      <View style={styles.head}>
        <Text style={styles.brand}>{t('app.name')}</Text>
        <Text style={styles.date}>{formatJalaliDate(new Date(ride.startedAt))}</Text>
      </View>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
        {paths.map((d, i) => (
          <Path
            key={i}
            d={d}
            stroke="#FB923C"
            strokeWidth={5}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
        ))}
        <Circle cx={start[0]} cy={start[1]} r={7} fill="#4ADE80" />
        <Circle cx={end[0]} cy={end[1]} r={7} fill="#FFFFFF" />
      </Svg>
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#18181B', borderRadius: 16, padding: 16, gap: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontFamily: fonts.bold, fontSize: 24, color: '#FB923C' },
  date: { fontFamily: fonts.regular, fontSize: 16, color: '#E4E4E7' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  fact: { width: '50%' },
  label: { fontFamily: fonts.regular, fontSize: 14, color: '#A1A1AA' },
  value: { fontFamily: fonts.bold, fontSize: 18, color: colors.primaryText },
});
