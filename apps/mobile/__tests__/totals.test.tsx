import type { SavedRide } from '@ride/ride';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api/client';
import { flushTotals, memoryTotals } from '../src/rides/totals';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { memoryRides } from '../test/rides';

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
  lines: [
    [
      [51.4, 35.7],
      [51.5, 35.8],
    ],
  ],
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
