import { formatJalaliDate } from '@ride/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps } from '../AppContext';
import { kmExactFa } from '../rides/format';
import { flushTotals } from '../rides/totals';
import { colors, touch, type } from '../theme';
import { durationFa } from '../trips/format';
import { BigButton, Screen } from '../ui';

export function RidesScreen() {
  const router = useRouter();
  const [rides, setRides] = useState(() => getAppDeps().rides.list());
  useFocusEffect(useCallback(() => setRides(getAppDeps().rides.list()), []));
  return (
    <Screen title="سفرهای ثبت‌شده" testID="rides-screen">
      {rides.map((r) => (
        <Pressable
          key={r.id}
          testID={`ride-${r.id}`}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/rides/[id]', params: { id: r.id } })}
          style={styles.ride}
        >
          <Text style={type.title}>{kmExactFa(r.distanceM)}</Text>
          <Text style={[type.body, styles.muted]}>
            {formatJalaliDate(new Date(r.startedAt))} · {durationFa(r.movingS)} در حرکت
          </Text>
        </Pressable>
      ))}
      <Text style={[type.body, styles.muted]}>
        {rides.length
          ? 'نقشه و جزئیات این سفرها فقط روی همین گوشی است. برای نگه‌داشتن، فایل GPX را جای دیگری ذخیره کن.'
          : 'هنوز سفری ثبت نکرده‌ای.'}
      </Text>
      {rides.length > 0 && <Totals />}
      <BigButton label="ثبت سفر" onPress={() => router.push('/ride')} testID="new-ride" />
      <AdSlot slot="journal" />
    </Screen>
  );
}

/** Off until the rider says yes; the answer can be changed here. */
function Totals() {
  const { totals, rides, api } = getAppDeps();
  const [share, setShare] = useState(() => totals.load().share);
  const choose = (yes: boolean) => {
    const s = totals.load();
    // taking a yes back deletes what was sent
    totals.save({ ...s, share: yes, forget: s.forget || (!yes && s.share === true) });
    setShare(yes);
    void flushTotals(totals, rides.list(), api);
  };
  if (share === null)
    return (
      <View style={styles.totals} testID="totals-question">
        <Text style={type.body}>
          آمار سفرهایت را برای بهتر شدن رکاب می‌فرستی؟ فقط روز، مسافت و مدت حرکت فرستاده می‌شود، نه
          جای تو و نه خط سفر.
        </Text>
        <BigButton label="می‌فرستم" onPress={() => choose(true)} testID="totals-yes" />
        <BigButton
          label="نه، نفرست"
          variant="secondary"
          onPress={() => choose(false)}
          testID="totals-no"
        />
      </View>
    );
  return (
    <>
      <Text style={[type.body, styles.muted]}>
        {share
          ? 'روز، مسافت و مدت حرکت سفرهایت فرستاده می‌شود.'
          : 'چیزی از سفرهایت فرستاده نمی‌شود.'}
      </Text>
      <BigButton
        label={share ? 'دیگر نفرست و قبلی‌ها را پاک کن' : 'فرستادن آمار سفرها'}
        variant="secondary"
        onPress={() => choose(!share)}
        testID={share ? 'totals-off' : 'totals-on'}
      />
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  totals: { gap: 12, padding: 16, borderRadius: 12, backgroundColor: '#FEF3C7' },
  ride: {
    minHeight: touch.primary,
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
