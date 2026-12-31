import type { UserMotorcycle } from '@ride/shared';
import { QueryClient } from '@tanstack/react-query';
import { renderRouter } from 'expo-router/testing-library';
import path from 'node:path';
import type { Api } from '../src/api/endpoints';
import { fuelContextFrom, setAppDeps, type AppDeps } from '../src/AppContext';
import { textOnly } from '../src/nav/voice';
import { createPackStore } from '../src/packs/store';
import type { AccountCache } from '../src/session/accountCache';
import { memoryDisk } from './packs';
import { memoryTrips } from './trip';
import { memoryHazards } from '../src/hazards/outbox';
import { memorySponsors } from '../src/ads/sponsorsDisk';
import { memoryFills } from '../src/rides/fills';
import { memoryTotals } from '../src/rides/totals';
import { createRecorder } from '../src/rides/recorder';
import { fakeTracker, memoryRides } from './rides';
import { useSession, type SessionStatus } from '../src/session/session';

export const ME = {
  id: '00000000-0000-4000-8000-000000000001',
  phoneE164: '+989121234567',
  displayName: null,
  weightKg: null,
  emergencyContacts: [],
  role: 'rider' as const,
  createdAt: '2026-12-20T10:00:00.000Z',
};

export const ONBOARDED = {
  ...ME,
  displayName: 'سارا',
  weightKg: 80,
  emergencyContacts: [{ name: 'مریم', phoneE164: '+989351112233' }],
};

export const MODEL = {
  id: '00000000-0000-4000-8000-0000000000aa',
  make: 'Honda',
  model: 'CRF300L',
  yearFrom: 2021,
  yearTo: null,
  tankL: 7.8,
};

export const BIKE: UserMotorcycle = {
  id: '00000000-0000-4000-8000-0000000000b1',
  modelId: MODEL.id,
  model: { make: 'Honda', model: 'CRF300L', yearFrom: 2021, tankL: 8 },
  nickname: null,
  odometerKm: null,
  luggageKg: 0,
  tankOverrideL: null,
  tankL: 8,
  fuelParams: {
    massKg: 142,
    massIncludesFuel: true,
    tankL: 8,
    reserveFraction: 0.15,
    cdA: 0.6,
    crrAsphalt: 0.02,
    crrUnpaved: 0.045,
    etaEngine: 0.23,
    etaDrivetrain: 0.88,
    auxPowerW: 150,
    idleLph: 0.5,
  },
  calibration: { factor: 1, n: 0, km: 0, spread: null, calibrated: false },
};

type Fns = Partial<Record<Exclude<keyof Api, 'client'>, unknown>> & {
  refresh?: () => Promise<string>;
};

/** A fake Api: every method is a jest.fn; override what a test needs. */
export function fakeApi(over: Fns = {}): Api {
  const { refresh, ...rest } = over;
  const base: Record<string, unknown> = {
    client: { refresh: jest.fn(refresh ?? (async () => 'ok')) },
    requestOtp: jest.fn(async () => ({ resendAfterS: 60, expiresInS: 120 })),
    verifyOtp: jest.fn(async () => ME),
    previewCode: jest.fn(async () => Promise.reject(new Error('no such page'))),
    logout: jest.fn(async () => {}),
    deleteAccount: jest.fn(async () => {}),
    me: jest.fn(async () => ME),
    updateMe: jest.fn(async (b: object) => ({ ...ME, ...b })),
    models: jest.fn(async () => [MODEL]),
    bikes: jest.fn(async () => []),
    packs: jest.fn(async () => []),
    addBike: jest.fn(async () => ({})),
    updateBike: jest.fn(async () => ({})),
    deleteBike: jest.fn(async () => {}),
    trips: jest.fn(async () => []),
    fuelLogs: jest.fn(async () => ({ bike: BIKE, logs: [] })),
    putFuelLog: jest.fn(async () => ({ bike: BIKE, logs: [] })),
    deleteFuelLog: jest.fn(async () => ({ bike: BIKE, logs: [] })),
    hazards: jest.fn(async () => []),
    ad: jest.fn(async () => null),
    adEvent: jest.fn(async () => {}),
    sponsoredPlaces: jest.fn(async () => []),
    sponsoredEvent: jest.fn(async () => {}),
    placeCalled: jest.fn(async () => {}),
    startRoute: jest.fn(async () => {}),
    putRideTotals: jest.fn(async () => {}),
    forgetRideTotals: jest.fn(async () => {}),
  };
  return { ...base, ...rest } as unknown as Api;
}

export function memoryCache(
  data: Awaited<ReturnType<AccountCache['load']>> = { me: null, bikes: null },
): AccountCache {
  return {
    load: async () => data,
    save: async (key, value) => void Object.assign(data, { [key]: value }),
    clear: async () => void Object.assign(data, { me: null, bikes: null }),
  };
}

const APP_DIR = path.join(__dirname, '../src/app');

/**
 * Render the REAL route tree (src/app) with a fake API. `status` seeds the session store;
 * the default `booting` runs the same launch path as the app.
 */
export async function renderApp(
  api: Api,
  opts: { url?: string; status?: SessionStatus; me?: object; deps?: Partial<AppDeps> } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  if (opts.me) queryClient.setQueryData(['me'], opts.me);
  const tracker = fakeTracker();
  const rides = opts.deps?.rides ?? memoryRides(tracker.logs);
  const fuelContext = fuelContextFrom(queryClient);
  setAppDeps({
    api,
    queryClient,
    packs: createPackStore({ disk: memoryDisk(), baseUrl: 'http://api' }),
    openIndex: () => {
      throw new Error('no pack in this test');
    },
    cache: memoryCache(),
    trips: memoryTrips(),
    positions: { allow: async () => false, watch: () => () => {} },
    voice: async () => textOnly,
    rides,
    recorder: createRecorder({ native: () => tracker.native, disk: rides, fuelContext }),
    fuelContext,
    fills: memoryFills(),
    hazards: memoryHazards(),
    totals: memoryTotals(),
    sponsors: memorySponsors(),
    voiceNotes: { record: async () => null, play: () => () => {} },
    share: { text: jest.fn(async () => {}), picture: jest.fn(async () => {}), clear: jest.fn() },
    sms: { open: jest.fn(async () => true) },
    notice: { accepted: () => true, accept: () => {} },
    shake: { watch: () => () => {} },
    crashSetting: { enabled: () => false, set: jest.fn() },
    server: { url: () => 'http://api', set: jest.fn() },
    baseUrl: 'http://api',
    ...opts.deps,
  });
  useSession.setState({ status: opts.status ?? 'booting' });
  const r = await renderRouter(APP_DIR, { initialUrl: opts.url ?? '/' });
  return { queryClient, tracker, rides, ...r };
}
