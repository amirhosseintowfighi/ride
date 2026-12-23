import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { getAppDeps, useApi } from '../../AppContext';
import { secureTokenStore } from '../../auth/secureTokenStore';
import { HomeScreen } from '../../HomeScreen';
import { useDraft } from '../../trips/draft';
import { needsOnboarding, useSession } from '../../session/session';

export default function Home() {
  const api = useApi();
  const qc = useQueryClient();
  const router = useRouter();
  const status = useSession((s) => s.status);
  const setStatus = useSession((s) => s.set);
  const online = status === 'online';
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me(), enabled: online });
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes(), enabled: online });

  // keep the last known account for offline mode
  useEffect(() => {
    if (online && me.data) void getAppDeps().cache.save('me', me.data);
  }, [online, me.data]);
  useEffect(() => {
    if (online && bikes.data) void getAppDeps().cache.save('bikes', bikes.data);
  }, [online, bikes.data]);

  if (online && me.data && needsOnboarding(me.data)) {
    return <Redirect href={{ pathname: '/profile', params: { onboarding: '1' } }} />;
  }
  return (
    <HomeScreen
      me={me.data ?? null}
      bikes={bikes.data ?? []}
      offline={!online}
      onPlan={() => router.push('/plan')}
      onTrips={() => router.push('/trips')}
      onMap={() => router.push('/map')}
      onPacks={() => router.push('/packs')}
      onGarage={() => router.push('/garage')}
      onProfile={() => router.push('/profile')}
      onOpenSpike={() => router.push('/spike')}
      onSignOut={async () => {
        await api.logout(await secureTokenStore.getRefresh());
        await getAppDeps().cache.clear();
        getAppDeps().trips.clear();
        useDraft.getState().reset();
        qc.clear();
        setStatus('signedOut');
      }}
    />
  );
}
