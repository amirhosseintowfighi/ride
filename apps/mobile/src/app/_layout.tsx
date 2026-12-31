import type { Me } from '@ride/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { setNavBar } from '../../modules/nav-bar';
import { ApiProvider, getAppDeps } from '../AppContext';
import { reconcileSession, useSession } from '../session/session';
import { ThemeProvider, useTheme } from '../design/theme';

/** While offline with a stored session, retry confirming it on this cadence and on app resume. */
const RECONCILE_EVERY_MS = 30_000;

// RTL is forced natively via app.json (expo-localization: supportsRTL/forcesRTL). Fonts are
// embedded at build time by the expo-font config plugin (no runtime download).
export default function RootLayout() {
  const { api, queryClient, cache, recorder } = getAppDeps();
  const status = useSession((s) => s.status);
  const { c } = useTheme();
  const path = usePathname();
  const recording = useStore(recorder, (s) => s.active !== null);
  const riding = /^\/(navigate\/|sos|crash|hazard)/.test(path) || (path === '/ride' && recording);

  useEffect(() => {
    const onMe = (me: Me) => queryClient.setQueryData(['me'], me);
    if (status === 'booting') void reconcileSession(api, onMe);
    if (status !== 'offline') return;
    void cache.load().then(({ me, bikes }) => {
      // only fill what this run hasn't fetched: the cache is older by definition
      if (me && !queryClient.getQueryData(['me'])) queryClient.setQueryData(['me'], me);
      if (bikes && !queryClient.getQueryData(['bikes'])) queryClient.setQueryData(['bikes'], bikes);
    });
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
  }, [status, api, queryClient, cache]);

  if (status === 'booting') {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.bg,
        }}
        testID="booting"
      >
        <ActivityIndicator size="large" color={c.accent} />
      </View>
    );
  }

  const signedIn = status === 'online' || status === 'offline';
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider api={api}>
        <ThemeProvider name={riding ? 'ride' : undefined}>
          <Frame strip={!path.startsWith('/navigate/')}>
            <ThemeProvider>
              <Stack
                screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}
              >
                <Stack.Protected guard={!signedIn}>
                  <Stack.Screen name="(auth)" />
                </Stack.Protected>
                <Stack.Protected guard={signedIn}>
                  <Stack.Screen name="(app)" />
                </Stack.Protected>
                {/* device spike (M0) works without an account or an API */}
                <Stack.Screen name="spike" />
                {/* the parts of the design; sends released apps home */}
                <Stack.Screen name="gallery" />
              </Stack>
            </ThemeProvider>
          </Frame>
        </ThemeProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}

/** What surrounds every screen: the bar with the clock and the room for Android's buttons. */
function Frame({ strip, children }: { strip: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { name, c } = useTheme();
  useEffect(() => setNavBar(name !== 'light'), [name]);
  return (
    <>
      <StatusBar style={name === 'light' ? 'dark' : 'light'} />
      {/* Android draws the app under its navigation bar; a tap there would leave the app */}
      <View
        style={{ flex: 1, paddingBottom: insets.bottom, backgroundColor: c.bg }}
        testID="app-root"
      >
        {children}
        {/* otherwise scrolled text runs through the clock and the battery (the head of navigation covers that already) */}
        {strip && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: insets.top,
              backgroundColor: c.bg,
            }}
            testID="status-bar-strip"
          />
        )}
      </View>
    </>
  );
}
