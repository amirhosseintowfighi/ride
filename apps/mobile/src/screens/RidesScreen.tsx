import { formatJalaliDate } from '@ride/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { getAppDeps } from '../AppContext';
import { kmExactFa } from '../rides/format';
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
          ? 'این سفرها فقط روی همین گوشی‌اند. برای نگه‌داشتن، فایل GPX را جای دیگری ذخیره کن.'
          : 'هنوز سفری ثبت نکرده‌ای.'}
      </Text>
      <BigButton label="ثبت سفر" onPress={() => router.push('/ride')} testID="new-ride" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  ride: {
    minHeight: touch.primary,
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
