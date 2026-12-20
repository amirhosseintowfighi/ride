import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { Api } from '../src/api/endpoints';
import { ApiProvider } from '../src/AppContext';
import { useNav, type Route } from '../src/nav/store';

export const ME = {
  id: '00000000-0000-4000-8000-000000000001',
  phoneE164: '+989121234567',
  displayName: null,
  weightKg: null,
  emergencyContacts: [],
  role: 'rider' as const,
  createdAt: '2026-12-20T10:00:00.000Z',
};

export const MODEL = {
  id: '00000000-0000-4000-8000-0000000000aa',
  make: 'Honda',
  model: 'CRF300L',
  yearFrom: 2021,
  yearTo: null,
  tankL: 7.8,
};

/** A fake Api: every method is a jest.fn; override what a test needs. */
export function fakeApi(over: Partial<Record<keyof Api, unknown>> = {}): Api {
  const base: Record<string, unknown> = {
    client: { refresh: jest.fn(async () => false) },
    requestOtp: jest.fn(async () => ({ resendAfterS: 60, expiresInS: 120 })),
    verifyOtp: jest.fn(async () => ME),
    logout: jest.fn(async () => {}),
    me: jest.fn(async () => ME),
    updateMe: jest.fn(async (b: object) => ({ ...ME, ...b })),
    models: jest.fn(async () => [MODEL]),
    bikes: jest.fn(async () => []),
    addBike: jest.fn(async () => ({})),
    updateBike: jest.fn(async () => ({})),
    deleteBike: jest.fn(async () => {}),
  };
  return { ...base, ...over } as unknown as Api;
}

export async function renderWith(ui: ReactElement, api: Api, stack: Route[] = [{ name: 'phone' }]) {
  useNav.setState({ stack });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  qc.setQueryData(['me'], ME);
  const r = await render(
    <QueryClientProvider client={qc}>
      <ApiProvider api={api}>{ui}</ApiProvider>
    </QueryClientProvider>,
  );
  return { qc, ...r };
}

export const top = () => useNav.getState().stack.at(-1);
