import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ApiClient } from './src/api/client';
import { createApi } from './src/api/endpoints';
import { ApiProvider } from './src/AppContext';
import { secureTokenStore } from './src/auth/secureTokenStore';
import { useNav } from './src/nav/store';
import { Root } from './src/Root';

// Android emulator reaches the host machine at 10.0.2.2. On a real phone set EXPO_PUBLIC_API_URL
// to http://<your-LAN-IP>:4000 (and API_HOST=0.0.0.0 on the API). See docs/manual-tests/M1.md.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000';

// RTL is forced natively via app.json (expo-localization: supportsRTL/forcesRTL). Fonts are
// embedded at build time by the expo-font config plugin (no runtime download).
export default function App() {
  const [deps] = useState(() => {
    const client = new ApiClient({
      baseUrl: API_URL,
      store: secureTokenStore,
      onSessionExpired: () => useNav.getState().reset({ name: 'phone' }),
    });
    return {
      api: createApi(client),
      queryClient: new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
      }),
    };
  });
  return (
    <QueryClientProvider client={deps.queryClient}>
      <ApiProvider api={deps.api}>
        <StatusBar style="dark" />
        <Root />
      </ApiProvider>
    </QueryClientProvider>
  );
}
