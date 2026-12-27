import { useQuery } from '@tanstack/react-query';
import type { SavedRide } from '@ride/ride';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { getAppDeps, useApi } from '../../AppContext';
import { secureTokenStore } from '../../auth/secureTokenStore';
import { HomeScreen } from '../../HomeScreen';
import { forgetRider } from '../../session/forget';
import { needsOnboarding, useSession } from '../../session/session';

export default function Home() {
  const api = useApi();
  const router = useRouter();
  const status = useSession((s) => s.status);
  const online = status === 'online';
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me(), enabled: online });
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes(), enabled: online });

  const recording = useStore(getAppDeps().recorder, (s) => s.active !== null);
  const [rides, setRides] = useState<SavedRide[]>([]);
  useFocusEffect(useCallback(() => setRides(getAppDeps().rides.list()), []));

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
      go={(path) => router.push(path)}
      recording={recording}
      hasRides={recording || rides.length > 0}
      onSignOut={async () => {
        await api.logout(await secureTokenStore.getRefresh());
        await forgetRider(getAppDeps());
      }}
    />
  );
}
