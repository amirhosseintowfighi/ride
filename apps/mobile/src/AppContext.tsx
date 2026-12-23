import { QueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { ApiClient } from './api/client';
import { createApi, type Api } from './api/endpoints';
import { secureTokenStore } from './auth/secureTokenStore';
import { gpsPositions, type Positions } from './nav/positions';
import { createVoice, type VoiceProvider } from './nav/voice';
import { createPackDisk } from './packs/disk';
import { openPackIndex, type OpenIndex } from './packs/openIndex';
import { createPackStore, type PackState } from './packs/store';
import { createAccountCache, type AccountCache } from './session/accountCache';
import { useSession } from './session/session';
import { createTripDisk, type TripDisk } from './trips/disk';
import type { StoreApi } from 'zustand/vanilla';

const Ctx = createContext<Api | null>(null);

export function ApiProvider({ api, children }: { api: Api; children: ReactNode }) {
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useApi(): Api {
  const api = useContext(Ctx);
  if (!api) throw new Error('useApi outside ApiProvider');
  return api;
}

export const usePacks = () => getAppDeps().packs;

export interface AppDeps {
  api: Api;
  queryClient: QueryClient;
  packs: StoreApi<PackState>;
  openIndex: OpenIndex;
  cache: AccountCache;
  trips: TripDisk;
  positions: Positions;
  voice: () => Promise<VoiceProvider>;
  /** where the API and the share pages live */
  baseUrl: string;
}

// Android emulator reaches the host machine at 10.0.2.2. On a real phone set EXPO_PUBLIC_API_URL
// to http://<your-LAN-IP>:4000 (and API_HOST=0.0.0.0 on the API). See docs/manual-tests/M1.md.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000';

let deps: AppDeps | null = null;

/** App-wide singletons. Tests inject fakes with `setAppDeps` before rendering the router. */
export function getAppDeps(): AppDeps {
  deps ??= {
    api: createApi(
      new ApiClient({
        baseUrl: API_URL,
        // refresh token only; the access token stays in memory (ApiClient)
        store: secureTokenStore,
        onSessionExpired: () => useSession.getState().set('signedOut'),
        onReachability: (ok) => {
          const s = useSession.getState();
          if (!ok && s.status === 'online') s.set('offline');
        },
      }),
    ),
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }),
    packs: createPackStore({ disk: createPackDisk(), baseUrl: API_URL }),
    openIndex: openPackIndex,
    cache: createAccountCache(),
    trips: createTripDisk(),
    positions: gpsPositions,
    voice: createVoice,
    baseUrl: API_URL,
  };
  return deps;
}

export function setAppDeps(d: AppDeps | null) {
  deps = d;
}
