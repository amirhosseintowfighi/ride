import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useApi } from '../../AppContext';
import { secureTokenStore } from '../../auth/secureTokenStore';
import { HomeScreen } from '../../HomeScreen';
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

  if (online && me.data && needsOnboarding(me.data)) {
    return <Redirect href={{ pathname: '/profile', params: { onboarding: '1' } }} />;
  }
  return (
    <HomeScreen
      me={me.data ?? null}
      bikes={bikes.data ?? []}
      offline={!online}
      onGarage={() => router.push('/garage')}
      onProfile={() => router.push('/profile')}
      onOpenSpike={() => router.push('/spike')}
      onSignOut={async () => {
        await api.logout(await secureTokenStore.getRefresh());
        qc.clear();
        setStatus('signedOut');
      }}
    />
  );
}
