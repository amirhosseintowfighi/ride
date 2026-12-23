import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { ApiProvider, getAppDeps } from '../AppContext';
import { reconcileSession, useSession } from '../session/session';
import { colors } from '../theme';

/** While offline with a stored session, retry confirming it on this cadence and on app resume. */
const RECONCILE_EVERY_MS = 30_000;

// RTL is forced natively via app.json (expo-localization: supportsRTL/forcesRTL). Fonts are
// embedded at build time by the expo-font config plugin (no runtime download).
export default function RootLayout() {
  const { api, queryClient } = getAppDeps();
  const status = useSession((s) => s.status);

  useEffect(() => {
    const onMe = (me: Parameters<Parameters<typeof reconcileSession>[1]>[0]) =>
      queryClient.setQueryData(['me'], me);
    if (status === 'booting') void reconcileSession(api, onMe);
    if (status !== 'offline') return;
    const tick = () =>
      void reconcileSession(api, onMe).then((s) => {
        if (s === 'online') void queryClient.invalidateQueries();
      });
    const timer = setInterval(tick, RECONCILE_EVERY_MS);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [status, api, queryClient]);

  if (status === 'booting') {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.bg,
        }}
        testID="booting"
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const signedIn = status === 'online' || status === 'offline';
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider api={api}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          {/* device spike (M0) works without an account or an API */}
          <Stack.Screen name="spike" />
        </Stack>
      </ApiProvider>
    </QueryClientProvider>
  );
}
