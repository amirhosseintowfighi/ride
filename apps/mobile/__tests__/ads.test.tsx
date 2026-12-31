import type { SavedRide } from '@ride/ride';
import type { SponsoredPlace } from '@ride/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Linking } from 'react-native';
import { inView } from '../src/ads/inView';
import { memorySponsors } from '../src/ads/sponsorsDisk';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { memoryRides } from '../test/rides';
import { fakeRoute, ROUTE_ID } from '../test/routes';
import appJson from '../app.json';
import pkg from '../package.json';

jest.mock('../src/ads/inView', () => ({ inView: jest.fn(async () => false) }));
const visible = jest.mocked(inView);

const AD = {
  id: '00000000-0000-4000-8000-00000000ad01',
  advertiser: 'فروشگاه آزمون',
  title: 'کلاه ایمنی',
  body: 'ارسال به همه‌ی شهرها',
  url: 'https://example.com/helmet',
  sample: false,
};
const online = { status: 'online' as const, me: ONBOARDED };
const RIDE_ID = '00000000-0000-4000-8000-00000000e001';
const oneRide = () => {
  const rides = memoryRides();
  rides.save({
    id: RIDE_ID,
    bikeId: null,
    title: 'سفر',
    startedAt: Date.UTC(2026, 11, 20, 8),
    endedAt: Date.UTC(2026, 11, 20, 9),
    lines: [
      [
        [49, 37],
        [49.1, 37.1],
      ],
    ],
    distanceM: 12_000,
    movingS: 900,
    elapsedS: 1000,
    avgKph: 48,
    maxKph: 80,
    gaps: 0,
    gapM: 0,
    profile: null,
    fuel: null,
  } as unknown as SavedRide);
  return rides;
};
const api = (over: object = {}) =>
  fakeApi({
    ad: jest.fn(async () => AD),
    adEvent: jest.fn(async () => {}),
    curatedRoute: jest.fn(async () => fakeRoute()),
    reviews: jest.fn(async () => ({ rating: null, items: [] })),
    myReview: jest.fn(async () => null),
    ...over,
  });
beforeEach(() => visible.mockResolvedValue(false));

describe('ad slots', () => {
  it.each([
    ['route_detail', `/routes/${ROUTE_ID}`],
    ['place_detail', `/reviews/places/${ROUTE_ID}`],
    ['ride_summary', `/rides/${RIDE_ID}`],
    ['trips_list', '/trips'],
    ['journal', '/rides'],
  ])('%s: labelled «تبلیغ», and the server is told the slot only', async (slot, url) => {
    const a = api();
    await renderApp(a, { ...online, url, deps: { rides: oneRide() } });
    const ad = await screen.findByTestId('ad');
    expect(ad).toHaveTextContent(/^تبلیغ/);
    expect(ad).toHaveTextContent(/فروشگاه آزمون/);
    expect(ad.props.accessibilityLabel).toMatch(/^تبلیغ/);
    expect(jest.mocked(a.ad).mock.calls).toEqual([[slot]]);
  });

  it('the pages with a slot are these five and no other', () => {
    const src = path.join(__dirname, '../src');
    const users = execFileSync('grep', ['-rlE', 'AdSlot|ads/', src], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .map((f) => path.relative(src, f))
      .filter((f) => !f.startsWith('ads/'))
      .sort();
    const withAds = users.filter((f) => f.startsWith('screens/'));
    expect(withAds).toEqual([
      'screens/MapScreen.tsx', // the «سپانسری» marker of a place, never an ad (see below)
      'screens/PlaceSearch.tsx',
      'screens/ReviewsScreen.tsx',
      'screens/RidesScreen.tsx',
      'screens/RouteScreen.tsx',
      'screens/SavedRideScreen.tsx',
      'screens/TripsScreen.tsx',
    ]);
    const slots = execFileSync('grep', ['-rl', '<AdSlot', src], { encoding: 'utf8' });
    expect(slots).not.toMatch(/Map|Search|Nav|Crash|Hazard|Sos/);
    expect(slots.trim().split('\n')).toHaveLength(5);
  });

  it('no ad while a ride is being recorded, on any page', async () => {
    const positions = { allow: async () => true, watch: () => () => {} };
    const a = api();
    const r = await renderApp(a, { ...online, url: '/ride', deps: { positions } });
    await fireEvent.press(await screen.findByTestId('ride-start'));
    await waitFor(() => expect(r.tracker.state.running).toBe(true));
    await act(async () => router.push('/trips'));
    expect(await screen.findByTestId('trips-screen')).toBeTruthy();
    expect(screen.queryByTestId('ad')).toBeNull();
    expect(a.ad).not.toHaveBeenCalled();
  });

  it('offline there is none, and an ad that does not come leaves no trace', async () => {
    const off = api();
    await renderApp(off, { status: 'offline', me: ONBOARDED, url: '/trips' });
    await screen.findByTestId('trips-screen');
    expect(off.ad).not.toHaveBeenCalled();
    const broken = api({ ad: jest.fn(async () => Promise.reject(new Error('x'))) });
    await renderApp(broken, { ...online, url: '/trips' });
    await waitFor(() => expect(broken.ad).toHaveBeenCalled());
    expect(screen.queryByTestId('ad')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('counts as seen once, and only when it was on the screen', async () => {
    const a = api();
    await renderApp(a, { ...online, url: '/trips' });
    await screen.findByTestId('ad');
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    expect(a.adEvent).not.toHaveBeenCalled();
    visible.mockResolvedValue(true);
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    expect(jest.mocked(a.adEvent).mock.calls).toEqual([['trips_list', AD.id, 'view']]);
  });

  it('a tap opens the link in the browser', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    const a = api();
    await renderApp(a, { ...online, url: '/trips' });
    await fireEvent.press(await screen.findByTestId('ad'));
    expect(open).toHaveBeenCalledWith(AD.url);
    expect(a.adEvent).toHaveBeenCalledWith('trips_list', AD.id, 'click');
  });

  it('there is no ad library in the app and no advertising id', () => {
    const names = Object.keys(pkg.dependencies).join(' ');
    expect(names).not.toMatch(/tapsell|adivery|yektanet|admob|\bads?\b|mobile-ads/i);
    expect(appJson.expo.android.blockedPermissions).toContain(
      'com.google.android.gms.permission.AD_ID',
    );
  });
});

describe('sponsored places kept on the phone', () => {
  const mark = (endsOn: string): SponsoredPlace => ({
    placeId: ROUTE_ID,
    label: 'x',
    endsOn,
    maxPerAnswer: 3,
    maxInTop3: 1,
  });

  it('are fetched when online and kept for the road', async () => {
    const sponsors = memorySponsors();
    const list = [mark('2099-01-01')];
    await renderApp(api({ sponsoredPlaces: jest.fn(async () => list) }), {
      ...online,
      deps: { sponsors },
    });
    await waitFor(() => expect(sponsors.load()).toEqual(list));
  });
});
