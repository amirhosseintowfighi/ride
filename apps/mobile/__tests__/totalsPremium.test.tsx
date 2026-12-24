import type { SavedRide } from '@ride/ride';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api/client';
import { flushTotals, memoryTotals } from '../src/rides/totals';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { memoryRides } from '../test/rides';
import { fakeRoute, ROUTE_ID } from '../test/routes';

const online = { status: 'online' as const, me: ONBOARDED };
const get = (id: string) => screen.getByTestId(id);
const ride = {
  id: '00000000-0000-4000-8000-00000000e001',
  bikeId: null,
  title: 'سفر',
  startedAt: Date.UTC(2026, 11, 20, 21), // half past midnight in Tehran
  endedAt: Date.UTC(2026, 11, 20, 22),
  distanceM: 12_345.6,
  movingS: 900.4,
} as unknown as SavedRide;

describe('ride totals', () => {
  it('nothing leaves the phone before the rider agrees', async () => {
    const api = { putRideTotals: jest.fn(async () => {}), forgetRideTotals: jest.fn() };
    const disk = memoryTotals();
    await flushTotals(disk, [ride], api);
    expect(api.putRideTotals).not.toHaveBeenCalled();
    disk.save({ share: true, sent: [], forget: false });
    await flushTotals(disk, [ride], api);
    await flushTotals(disk, [ride], api);
    expect(api.putRideTotals).toHaveBeenCalledTimes(1);
    expect(api.putRideTotals).toHaveBeenCalledWith(ride.id, {
      day: '2026-12-21',
      distanceM: 12_346,
      movingS: 900,
    });
  });

  it('a change of mind deletes them on the server, later if there is no network', async () => {
    const disk = memoryTotals({ share: false, sent: [ride.id], forget: true });
    const forgetRideTotals = jest.fn(async () => Promise.reject(new ApiError(0, 'network')));
    await flushTotals(disk, [ride], { putRideTotals: jest.fn(), forgetRideTotals });
    expect(disk.load().forget).toBe(true);
    await flushTotals(disk, [ride], { putRideTotals: jest.fn(), forgetRideTotals: async () => {} });
    expect(disk.load()).toEqual({ share: false, sent: [], forget: false });
  });

  it('the list of rides asks once and says what is sent', async () => {
    const rides = memoryRides();
    rides.save(ride);
    const api = fakeApi();
    await renderApp(api, { ...online, url: '/rides', deps: { rides } });
    expect(await screen.findByTestId('totals-question')).toHaveTextContent(/نه جای تو/);
    await fireEvent.press(get('totals-yes'));
    await waitFor(() => expect(api.putRideTotals).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('totals-question')).toBeNull();
    await fireEvent.press(get('totals-off'));
    await waitFor(() => expect(api.forgetRideTotals).toHaveBeenCalled());
  });
});

describe('premium', () => {
  const none = { active: false, until: null };
  const offer = { plan: 'monthly', amountRial: 0, test: true };
  const locked = () => fakeRoute({ premium: true, locked: true, line: [] });

  it('a locked route shows itself, but leads to the offer instead of the planner', async () => {
    const r = await renderApp(fakeApi({ curatedRoute: jest.fn(async () => locked()) }), {
      ...online,
      url: `/routes/${ROUTE_ID}`,
    });
    expect(await screen.findByTestId('route-locked')).toBeTruthy();
    expect(screen.queryByTestId('ride-route')).toBeNull();
    await fireEvent.press(get('open-premium'));
    await waitFor(() => expect(r.getPathname()).toBe('/premium'));
  });

  it('the test purchase says that no money moves, and opens the premium', async () => {
    const until = '2027-01-20T10:00:00.000Z';
    const api = fakeApi({
      subscription: jest.fn(async () => ({ ...none, offer })),
      premiumOfferSeen: jest.fn(async () => {}),
      checkout: jest.fn(async () => ({ ref: 'stub_1', redirectUrl: 'ride://x' })),
      verifyCheckout: jest.fn(async () => ({ active: true, until, offer })),
    });
    await renderApp(api, { ...online, url: '/premium' });
    expect(await screen.findByTestId('premium-test')).toHaveTextContent(/پولی کم نمی‌شود/);
    await waitFor(() => expect(api.premiumOfferSeen).toHaveBeenCalledTimes(1));
    await fireEvent.press(get('premium-buy'));
    expect(await screen.findByTestId('premium-until')).toHaveTextContent(/۳۰ دی ۱۴۰۵/);
    expect(api.verifyCheckout).toHaveBeenCalledWith('stub_1');
  });

  it('with nothing for sale it says so', async () => {
    const api = fakeApi({ subscription: jest.fn(async () => ({ ...none, offer: null })) });
    await renderApp(api, { ...online, url: '/premium' });
    expect(await screen.findByTestId('premium-none')).toBeTruthy();
    expect(screen.queryByTestId('premium-buy')).toBeNull();
  });
});
