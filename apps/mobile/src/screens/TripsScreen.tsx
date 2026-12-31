import { formatDecimalFa, t, type TripSummary } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps, useApi } from '../AppContext';
import { useSession } from '../session/session';
import { durationFa, kmFa } from '../trips/format';
import { BigButton, EmptyState, LinkCard, Screen, Txt } from '../ui';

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
        <LinkCard
          key={trip.id}
          testID={`trip-${trip.id}`}
          onPress={() => router.push({ pathname: '/trips/[id]', params: { id: trip.id } })}
        >
          <Txt as="h2">{trip.title}</Txt>
          <Txt tone="muted">
            {kmFa(trip.distanceM)} · {durationFa(trip.durationS)} · سختی{' '}
            {formatDecimalFa(trip.difficulty)}
          </Txt>
          {!here.has(trip.id) && <Txt>روی این گوشی نیست. با اینترنت بازش کن تا بماند.</Txt>}
        </LinkCard>
      ))}
      {all.length === 0 &&
        (online && remote.isPending ? (
          <Txt>{t('common.loading')}</Txt>
        ) : (
          <EmptyState art="noTrips">
            <Txt>هنوز سفری ذخیره نکرده‌ای.</Txt>
          </EmptyState>
        ))}
      <BigButton label="برنامه‌ریزی سفر" onPress={() => router.push('/plan')} testID="new-trip" />
      <AdSlot slot="trips_list" />
    </Screen>
  );
}
