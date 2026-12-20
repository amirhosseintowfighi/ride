import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { useApi } from './AppContext';
import { HomeScreen } from './HomeScreen';
import { currentRoute, useNav } from './nav/store';
import { BikeFormScreen } from './screens/BikeFormScreen';
import { CodeScreen } from './screens/CodeScreen';
import { nextAfterSignIn } from './screens/flow';
import { GarageScreen } from './screens/GarageScreen';
import { PhoneScreen } from './screens/PhoneScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SpikeScreen } from './spike/SpikeScreen';
import { colors } from './theme';

/** Restores the session on start, then renders the current route. */
export function Root() {
  const api = useApi();
  const qc = useQueryClient();
  const nav = useNav();
  const route = useNav(currentRoute);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (await api.client.refresh()) {
          const me = await api.me();
          qc.setQueryData(['me'], me);
          if (alive) nav.reset(nextAfterSignIn(me));
        }
      } catch {
        // offline at start with a stored session: M1 has no offline home yet → sign-in screen.
        // (Offline session restore comes with the offline data layer, after the device spike.)
      } finally {
        if (alive) setBooting(false);
      }
    })();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => useNav.getState().pop());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  if (booting) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.bg,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  switch (route.name) {
    case 'phone':
      return <PhoneScreen />;
    case 'code':
      return <CodeScreen phoneE164={route.phoneE164} resendAfterS={route.resendAfterS} />;
    case 'profile':
      return <ProfileScreen onboarding={route.onboarding} />;
    case 'garage':
      return <GarageScreen onboarding={route.onboarding} />;
    case 'bikeForm':
      return <BikeFormScreen bikeId={route.bikeId} />;
    case 'spike':
      return <SpikeScreen onBack={() => nav.pop()} />;
    case 'home':
      return <HomeRoute />;
  }
}

function HomeRoute() {
  const api = useApi();
  const qc = useQueryClient();
  const nav = useNav();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me() });
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes() });
  if (!me.data) return null;
  return (
    <HomeScreen
      me={me.data}
      bikes={bikes.data ?? []}
      onGarage={() => nav.push({ name: 'garage', onboarding: false })}
      onProfile={() => nav.push({ name: 'profile', onboarding: false })}
      onOpenSpike={() => nav.push({ name: 'spike' })}
      onSignOut={async () => {
        const { secureTokenStore } = await import('./auth/secureTokenStore');
        await api.logout(await secureTokenStore.getRefresh());
        qc.clear();
        nav.reset({ name: 'phone' });
      }}
    />
  );
}
