import type { SavedRide } from '@ride/ride';
import { formatJalaliDate, formatNumberFa, t } from '@ride/shared';
import type { Ref } from 'react';
import { radius, space } from '@ride/ui';
import { View } from 'react-native';
import { themed, ThemeProvider, Txt } from '../design/theme';
import { durationFa } from '../trips/format';
import { kmExactFa } from './format';
import type { ViewElement } from './share';
import { Track } from './Track';

/** The picture to share, always dark. Drawn from the ride alone, without a map, so also offline. */
export function RideCard(props: { ride: SavedRide; ref?: Ref<ViewElement> }) {
  return (
    <ThemeProvider name="dark">
      <Picture {...props} />
    </ThemeProvider>
  );
}

function Picture({ ride, ref }: { ride: SavedRide; ref?: Ref<ViewElement> }) {
  const s = useStyles();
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
    <View ref={ref} collapsable={false} style={s.card} testID="ride-card">
      <View style={s.head}>
        <Txt as="h1" tone="accentText">
          {t('app.name')}
        </Txt>
        <Txt>{formatJalaliDate(new Date(ride.startedAt))}</Txt>
      </View>
      <Track lines={ride.lines} height={200} />
      <View style={s.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={s.fact}>
            <Txt as="caption" tone="muted">
              {label}
            </Txt>
            <Txt as="h2">{value}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = themed((c) => ({
  card: { backgroundColor: c.surface, borderRadius: radius.card, padding: space[3], gap: space[2] },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space[2] },
  fact: { width: '50%' },
}));
