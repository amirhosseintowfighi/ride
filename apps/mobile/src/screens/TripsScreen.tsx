import { formatDecimalFa, t, type TripSummary } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps, useApi } from '../AppContext';
import { useSession } from '../session/session';
import { colors, touch, type } from '../theme';
import { durationFa, kmFa } from '../trips/format';
import { BigButton, Screen } from '../ui';

/** Trips on this phone first; the account's other trips are listed when there is a network. */
export function TripsScreen() {
  const api = useApi();
  const router = useRouter();
  const online = useSession((s) => s.status) === 'online';
  const [local, setLocal] = useState<TripSummary[]>([]);
  useFocusEffect(useCallback(() => setLocal(getAppDeps().trips.list()), []));
  const remote = useQuery({ queryKey: ['trips'], queryFn: () => api.trips(), enabled: online });

  const here = new Set(local.map((x) => x.id));
  const elsewhere = (remote.data ?? []).filter((x) => !here.has(x.id));
  const all = [...local, ...elsewhere];
  return (
    <Screen title="سفرهای من" testID="trips-screen">
      {all.map((trip) => (
        <Pressable
          key={trip.id}
          testID={`trip-${trip.id}`}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/trips/[id]', params: { id: trip.id } })}
          style={styles.trip}
        >
          <Text style={type.title}>{trip.title}</Text>
          <Text style={[type.body, styles.muted]}>
            {kmFa(trip.distanceM)} · {durationFa(trip.durationS)} · سختی{' '}
            {formatDecimalFa(trip.difficulty)}
          </Text>
          {!here.has(trip.id) && (
            <Text style={type.body}>روی این گوشی نیست. با اینترنت بازش کن تا بماند.</Text>
          )}
        </Pressable>
      ))}
      {all.length === 0 && (
        <Text style={type.body}>
          {online && remote.isPending ? t('common.loading') : 'هنوز سفری ذخیره نکرده‌ای.'}
        </Text>
      )}
      <BigButton label="برنامه‌ریزی سفر" onPress={() => router.push('/plan')} testID="new-trip" />
      <AdSlot slot="trips_list" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  trip: {
    minHeight: touch.primary,
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
