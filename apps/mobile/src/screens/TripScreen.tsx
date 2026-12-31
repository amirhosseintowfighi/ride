import { t } from '@ride/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Share } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { useTheme } from '../design/theme';
import { TripView } from '../trips/TripView';
import { BigButton, EmptyState, ErrorText, Screen, Txt } from '../ui';

/** A saved trip, read from the phone; from the account only when it isn't here yet. */
export function TripScreen({ id }: { id: string }) {
  const { c } = useTheme();
  const api = useApi();
  const qc = useQueryClient();
  const router = useRouter();
  const { trips, baseUrl } = getAppDeps();
  const online = useSession((s) => s.status) === 'online';
  const [local, setLocal] = useState(() => trips.get(id));
  const remote = useQuery({
    queryKey: ['trip', id],
    queryFn: () => api.trip(id),
    enabled: online && !local,
  });
  const trip = local ?? remote.data ?? null;
  useEffect(() => {
    if (remote.data) trips.save(remote.data);
  }, [remote.data, trips]);

  const keepSlug = (shareSlug: string | null) => {
    const next = { ...trip!, shareSlug };
    trips.save(next);
    setLocal(next);
  };
  const share = useMutation({
    mutationFn: async () => {
      const slug = await api.shareTrip(id);
      keepSlug(slug);
      await Share.share({ message: `${trip!.title}\n${baseUrl}/t/${slug}` });
    },
  });
  const unshare = useMutation({
    mutationFn: () => api.unshareTrip(id),
    onSuccess: () => keepSlug(null),
  });
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.deleteTrip(id),
    onSuccess: () => {
      trips.remove(id);
      void qc.invalidateQueries({ queryKey: ['trips'] });
      router.replace('/trips');
    },
  });

  if (!trip) {
    return (
      <Screen title="سفر" testID="trip-missing">
        {online && remote.isPending ? (
          <ActivityIndicator size="large" color={c.accent} />
        ) : (
          <EmptyState art={online ? 'broken' : 'offline'}>
            <Txt>
              {online ? errorFa(remote.error) : 'این سفر روی گوشی نیست. با اینترنت بازش کن.'}
            </Txt>
          </EmptyState>
        )}
      </Screen>
    );
  }
  const error = share.error ?? unshare.error ?? remove.error;
  return (
    <Screen title={trip.title} testID="trip-screen">
      <BigButton
        label="شروع مسیریابی"
        onPress={() => router.push(`/navigate/${id}`)}
        testID="start-navigation"
      />
      <TripView plan={trip.plan} />
      {online && (
        <>
          <Txt tone="muted">
            هر کس لینک را داشته باشد شروع و پایان مسیر را می‌بیند، ولی اسم، موتور و ساعت حرکتت را
            نه.
          </Txt>
          <BigButton
            label={share.isPending ? t('common.loading') : 'فرستادن لینک'}
            disabled={share.isPending}
            onPress={() => share.mutate()}
            testID="share-trip"
          />
          {trip.shareSlug && (
            <BigButton
              label="خاموش کردن لینک"
              variant="secondary"
              onPress={() => unshare.mutate()}
              testID="unshare-trip"
            />
          )}
          {confirming ? (
            <BigButton
              label="حذف برای همیشه"
              onPress={() => remove.mutate()}
              testID="confirm-delete"
            />
          ) : (
            <BigButton
              label="حذف سفر"
              variant="secondary"
              onPress={() => setConfirming(true)}
              testID="delete-trip"
            />
          )}
          <ErrorText>{error ? errorFa(error) : null}</ErrorText>
        </>
      )}
    </Screen>
  );
}
