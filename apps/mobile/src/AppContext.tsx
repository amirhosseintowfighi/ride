import type { Me, UserMotorcycle } from '@ride/shared';
import { QueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { ApiClient } from './api/client';
import { createSponsorsDisk, type SponsorsDisk } from './ads/sponsorsDisk';
import { createApi, type Api } from './api/endpoints';
import { secureTokenStore } from './auth/secureTokenStore';
import { createHazardDisk, type HazardDisk } from './hazards/outbox';
import { voiceNotes, type VoiceNotes } from './hazards/voiceNotes';
import { gpsPositions, type Positions } from './nav/positions';
import { createVoice, type VoiceProvider } from './nav/voice';
import { createPackDisk } from './packs/disk';
import { openPackIndex, type OpenIndex } from './packs/openIndex';
import { createPackStore, type PackState } from './packs/store';
import { createAccountCache, type AccountCache } from './session/accountCache';
import { createRideDisk, type RideDisk } from './rides/disk';
import { createFillDisk, type FillDisk } from './rides/fills';
import { createRecorder, type RecorderState, type RideFuelContext } from './rides/recorder';
import { createTotalsDisk, type TotalsDisk } from './rides/totals';
import { shareTarget, type ShareTarget } from './rides/share';
import {
  createCrashSetting,
  shakeSensor,
  type CrashSetting,
  type ShakeSensor,
} from './safety/crash';
import { createSafetyNotice, type SafetyNotice } from './safety/notice';
import { smsComposer, type SmsComposer } from './safety/sms';
import { useSession } from './session/session';
import { rideTracker } from '../modules/ride-tracker';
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
  rides: RideDisk;
  recorder: StoreApi<RecorderState>;
  /** the bike, its load and its personal factor, as the phone knows them now */
  fuelContext: (bikeId: string | null) => RideFuelContext | null;
  fills: FillDisk;
  /** hazard reports waiting for a connection */
  hazards: HazardDisk;
  voiceNotes: VoiceNotes;
  totals: TotalsDisk;
  /** the places that are sponsored now, so they are marked offline too */
  sponsors: SponsorsDisk;
  share: ShareTarget;
  sms: SmsComposer;
  notice: SafetyNotice;
  shake: ShakeSensor;
  crashSetting: CrashSetting;
  /** where the API and the share pages live */
  baseUrl: string;
}

// Android emulator reaches the host machine at 10.0.2.2. On a real phone set EXPO_PUBLIC_API_URL
// to http://<your-LAN-IP>:4000 (and API_HOST=0.0.0.0 on the API). See docs/manual-tests/M1.md.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000';

let deps: AppDeps | null = null;

/** same guess as the API while the rider hasn't told us their weight */
const DEFAULT_RIDER_KG = 80;
export const fuelContextFrom =
  (qc: QueryClient) =>
  (bikeId: string | null): RideFuelContext | null => {
    const bike = qc.getQueryData<UserMotorcycle[]>(['bikes'])?.find((b) => b.id === bikeId);
    if (!bike) return null;
    const riderKg = qc.getQueryData<Me>(['me'])?.weightKg ?? DEFAULT_RIDER_KG;
    return {
      bike: bike.fuelParams,
      load: { riderKg, luggageKg: bike.luggageKg, passengerKg: 0 },
      calibration: bike.calibration,
    };
  };

/** App-wide singletons. Tests inject fakes with `setAppDeps` before rendering the router. */
export function getAppDeps(): AppDeps {
  if (deps) return deps;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
  });
  const rides = createRideDisk();
  const fuelContext = fuelContextFrom(queryClient);
  deps = {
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
    queryClient,
    packs: createPackStore({ disk: createPackDisk(), baseUrl: API_URL }),
    openIndex: openPackIndex,
    cache: createAccountCache(),
    trips: createTripDisk(),
    positions: gpsPositions,
    voice: createVoice,
    rides,
    recorder: createRecorder({ native: rideTracker, disk: rides, fuelContext }),
    fuelContext,
    fills: createFillDisk(),
    hazards: createHazardDisk(),
    voiceNotes,
    totals: createTotalsDisk(),
    sponsors: createSponsorsDisk(),
    share: shareTarget,
    sms: smsComposer,
    notice: createSafetyNotice(),
    shake: shakeSensor,
    crashSetting: createCrashSetting(),
    baseUrl: API_URL,
  };
  return deps;
}

export function setAppDeps(d: AppDeps | null) {
  deps = d;
}
