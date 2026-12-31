import type { Reading } from '@ride/nav';
import { normalizeFa } from '@ride/shared';
import { mapColours } from '@ride/ui';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as RN from 'react-native';
import { Alert } from 'react-native';
import { DatabaseSync } from 'node:sqlite';
import { Linking } from 'react-native';
import { memorySponsors } from '../src/ads/sponsorsDisk';
import { createPackStore } from '../src/packs/store';
import { ApiError } from '../src/api/client';
import type { AccountCache } from '../src/session/accountCache';
import { fakeApi, memoryCache, ONBOARDED, renderApp } from '../test/helpers';
import { fakePack, memoryDisk, rangeServer } from '../test/packs';

const flyTo = jest.requireMock<{ __flyTo: jest.Mock }>('@maplibre/maplibre-react-native').__flyTo;

/** Same layout as apps/api/src/packs/indexDb.ts (its tests run the shared queries on the real file). */
function testIndex(schemaVersion = 3) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE meta (key TEXT, value TEXT);
    CREATE TABLE categories (key TEXT, name_fa TEXT, icon TEXT, ord INTEGER);
    CREATE TABLE places (id TEXT, category TEXT, name TEXT, name_en TEXT, lat REAL, lon REAL, phone TEXT,
      opening_hours TEXT, verified INTEGER, fuel_types TEXT);
    CREATE TABLE settlements (osm_id TEXT, kind TEXT, name TEXT, name_fa TEXT, name_en TEXT,
      population INTEGER, lat REAL, lon REAL);
    CREATE VIRTUAL TABLE search USING fts5(text, kind UNINDEXED, ref UNINDEXED);
    INSERT INTO meta VALUES ('schema_version', '${schemaVersion}');
    INSERT INTO categories VALUES ('fuel','پمپ‌بنزین','fuel',1), ('hospital','بیمارستان','hospital',2);
    INSERT INTO places VALUES
      ('p1','fuel','جایگاه آزمون',NULL,37.1,49.1,NULL,NULL,0,'[]'),
      ('p2','hospital','بیمارستان آزمون',NULL,37.2,49.2,'+981312345678',NULL,1,'[]');
    INSERT INTO settlements VALUES ('node/729168345','town','ماسوله',NULL,NULL,393,37.155,48.99);
  `);
  const add = db.prepare('INSERT INTO search VALUES (?,?,?)');
  add.run(normalizeFa('جایگاه آزمون'), 'place', 'p1');
  add.run(normalizeFa('بیمارستان آزمون'), 'place', 'p2');
  add.run(normalizeFa('ماسوله'), 'settlement', 'node/729168345');
  return {
    run: async (sql: string, params: (string | number)[]) =>
      db.prepare(sql).all(...params) as Record<string, unknown>[],
    close: () => {},
  };
}

function setup(version = 3) {
  const p = fakePack();
  const disk = memoryDisk();
  for (const f of p.pack.files) disk.partial(p.pack, f.name).append(p.content[f.name]);
  disk.commit(p.pack);
  const packs = createPackStore({ disk, baseUrl: 'http://api' });
  return { p, deps: { packs, openIndex: () => testIndex(version) } };
}
const shownPois = () =>
  (screen.getByTestId('pois').props.data as { features: { id: string }[] }).features.map(
    (f) => f.id,
  );

describe('map screen (offline)', () => {
  beforeEach(() => flyTo.mockClear());

  it('without a pack, says so and leads to the downloads', async () => {
    const r = await renderApp(fakeApi(), { url: '/map', status: 'offline' });
    await fireEvent.press(await screen.findByTestId('open-packs'));
    await waitFor(() => expect(r.getPathname()).toBe('/packs'));
  });

  it('a link with ?q= opens search with the results already there', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), {
      url: `/map?q=${encodeURIComponent('ماسو')}`,
      status: 'offline',
      deps,
    });
    expect((await screen.findByTestId('search-input')).props.value).toBe('ماسو');
    expect((await screen.findAllByText('ماسوله')).length).toBeGreaterThan(0);
  });

  it('reads the map from the downloaded file only, with attribution', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    const style = String((await screen.findByTestId('maplibre')).props.accessibilityHint);
    expect(style).toContain('pmtiles://file:///packs/test-area/v1/tiles.pmtiles');
    expect(style).not.toMatch(/https?:/);
    expect(screen.getByText('© مشارکت‌کنندگان OpenStreetMap')).toBeTruthy();
  });

  it('places are symbols close by and dots further away; a verified one has a tick', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    await screen.findByTestId('filter-fuel');
    const { features } = screen.getByTestId('pois').props.data as {
      features: { properties: { symbol: string } }[];
    };
    expect(features.map((f) => f.properties.symbol)).toEqual([
      'place-fuel',
      'place-hospital-verified',
    ]);
    expect(screen.getByTestId('layer-poi-dots').props.maxzoom).toBe(11);
    expect(screen.getByTestId('layer-poi-symbols').props.minzoom).toBe(11);
  });

  it('is light or dark like the phone', async () => {
    const phone = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    const { deps } = setup();
    const style = () => String(screen.getByTestId('maplibre').props.accessibilityHint);
    const r = await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    await screen.findByTestId('filter-fuel');
    expect(style()).toContain(mapColours.light.land);
    await r.unmount();
    phone.mockReturnValue('dark');
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    await screen.findByTestId('filter-fuel');
    expect(style()).toContain(mapColours.dark.land);
    expect(screen.getByTestId('layer-poi-names').props.paint['text-color']).toBe(
      mapColours.dark.names,
    );
    phone.mockRestore();
  });

  it('filters places by category', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    const fuel = await screen.findByTestId('filter-fuel');
    expect(shownPois()).toEqual(['p1', 'p2']);
    await fireEvent.press(fuel);
    expect(shownPois()).toEqual(['p2']);
    await fireEvent.press(screen.getByTestId('filter-fuel'));
    expect(shownPois()).toEqual(['p1', 'p2']);
  });

  it('finds «ماسوله» typed with Arabic letters or in part, and flies there', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    await screen.findByTestId('filter-fuel');
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'xyz');
    expect(await screen.findByText('در این نقشه پیدا نشد.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ماسو');
    await fireEvent.press(await screen.findByTestId('hit-node/729168345'));
    expect(flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [48.99, 37.155] }));
    expect(screen.getByTestId('place-card')).toHaveTextContent(/ماسوله/);
    expect(screen.queryByTestId('search-panel')).toBeNull();
  });

  it('a place leads to its rating and reviews; a town has none', async () => {
    const { deps } = setup();
    const api = fakeApi({
      reviews: jest.fn(async () => ({ rating: null, items: [] })),
      myReview: jest.fn(async () => null),
    });
    const r = await renderApp(api, { url: '/map', status: 'online', me: ONBOARDED, deps });
    await screen.findByTestId('filter-fuel');
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ماسوله');
    await fireEvent.press(await screen.findByTestId('hit-node/729168345'));
    expect(screen.queryByTestId('open-reviews')).toBeNull();
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'جایگاه');
    await fireEvent.press(await screen.findByTestId('hit-p1'));
    await fireEvent.press(screen.getByTestId('open-reviews'));
    await waitFor(() => expect(r.getPathname()).toBe('/reviews/places/p1'));
    expect(await screen.findByText('جایگاه آزمون')).toBeTruthy();
  });

  it('results say what they are: a town and an attraction can share a name', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    await screen.findByTestId('filter-fuel');
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'آزمون');
    expect(await screen.findByTestId('hit-p1')).toHaveTextContent('جایگاه آزمونپمپ‌بنزین');
    expect(screen.getByTestId('hit-p2')).toHaveTextContent('بیمارستان آزمونبیمارستان');
  });

  it('a sponsored place says so in the results and on its card, also offline, until its last day', async () => {
    const { deps } = setup();
    const label = 'صبحانه از ۶ صبح';
    const sponsors = memorySponsors([
      { placeId: 'p1', label, endsOn: '2099-01-01', maxPerAnswer: 3, maxInTop3: 1 },
      { placeId: 'p2', label, endsOn: '2020-01-01', maxPerAnswer: 3, maxInTop3: 1 },
    ]);
    const api = fakeApi();
    await renderApp(api, { url: '/map', status: 'offline', deps: { ...deps, sponsors } });
    await screen.findByTestId('filter-fuel');
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'آزمون');
    expect(await screen.findByTestId('hit-p1')).toHaveTextContent(/سپانسری.*صبحانه از ۶ صبح/);
    expect(screen.getByTestId('hit-p2')).not.toHaveTextContent(/سپانسری/);
    // the marker is all it gets: the verified place is still first
    const order = screen.getAllByTestId(/^hit-/).map((x) => x.props.testID as string);
    expect(order).toEqual(['hit-p2', 'hit-p1']);
    await fireEvent.press(screen.getByTestId('hit-p1'));
    expect(screen.getByTestId('place-card')).toHaveTextContent(/سپانسری.*صبحانه از ۶ صبح/);
    expect(api.sponsoredEvent).not.toHaveBeenCalled(); // no connection, nothing to count
  });

  it.each([
    ['of the list', { maxPerAnswer: 1, maxInTop3: 3 }],
    ['of the first three results', { maxPerAnswer: 3, maxInTop3: 1 }],
  ])('a sponsored place over the cap %s is an ordinary result', async (_, caps) => {
    const { deps } = setup();
    const mark = { label: 'x', endsOn: '2099-01-01', ...caps };
    const sponsors = memorySponsors([
      { placeId: 'p1', ...mark },
      { placeId: 'p2', ...mark },
    ]);
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps: { ...deps, sponsors } });
    await screen.findByTestId('filter-fuel');
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'آزمون');
    await screen.findByTestId('hit-p1');
    expect(screen.getAllByTestId('sponsored-mark')).toHaveLength(1);
  });

  it('an opened card of a sponsored place is counted by its id alone', async () => {
    const { deps } = setup();
    const sponsoredPlaces = jest.fn(async () => [
      { placeId: 'p1', label: 'x', endsOn: '2099-01-01', maxPerAnswer: 3, maxInTop3: 1 },
    ]);
    const api = fakeApi({ sponsoredPlaces });
    await renderApp(api, { url: '/map', status: 'online', me: ONBOARDED, deps });
    await screen.findByTestId('filter-fuel');
    await fireEvent.press(screen.getByTestId('open-search'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'جایگاه');
    const row = await screen.findByTestId('hit-p1');
    await waitFor(() => expect(row).toHaveTextContent(/سپانسری/));
    const seen = { viewableItems: [{ item: { id: 'p1' } }], changed: [] };
    for (let i = 0; i < 2; i++)
      await fireEvent(screen.getByTestId('search-results'), 'viewableItemsChanged', seen);
    await fireEvent.press(row);
    expect(jest.mocked(api.sponsoredEvent).mock.calls).toEqual([
      ['view', ['p1']],
      ['click', ['p1']],
    ]);
    expect(sponsoredPlaces.mock.calls.every((c) => c.length === 0)).toBe(true);
  });

  it('a call from the card of a sponsored place is counted, one from an ordinary place is not', async () => {
    const { deps } = setup();
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    // (the server never sponsors a hospital; it is the place with a phone number in this pack)
    for (const paid of [true, false]) {
      const list = paid
        ? [{ placeId: 'p2', label: 'x', endsOn: '2099-01-01', maxPerAnswer: 3, maxInTop3: 1 }]
        : [];
      const api = fakeApi({ sponsoredPlaces: jest.fn(async () => list) });
      const r = await renderApp(api, { url: '/map', status: 'online', me: ONBOARDED, deps });
      await screen.findByTestId('filter-fuel');
      await fireEvent.press(screen.getByTestId('open-search'));
      await fireEvent.changeText(screen.getByTestId('search-input'), 'بیمارستان');
      const row = await screen.findByTestId('hit-p2');
      if (paid) await waitFor(() => expect(row).toHaveTextContent(/سپانسری/));
      await fireEvent.press(row);
      await fireEvent.press(screen.getByTestId('call-place'));
      expect(openURL).toHaveBeenLastCalledWith('tel:+981312345678');
      expect(jest.mocked(api.placeCalled).mock.calls).toEqual(paid ? [['p2']] : []);
      await r.unmount();
    }
    openURL.mockRestore();
  });

  it('results say what they are when picking a trip point too', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/plan', status: 'online', me: ONBOARDED, deps });
    await fireEvent.press(await screen.findByTestId('add-point'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'جایگاه');
    expect(await screen.findByText('پمپ‌بنزین')).toBeTruthy();
  });

  it('a trip point can be far from the map on the phone: only an exact name stops there', async () => {
    const { deps } = setup();
    const hit = { name: 'ماسال', region: 'گیلان', lat: 37.36, lon: 49.13 };
    const geocode = jest.fn(async () => ({ provider: 'neshan', hits: [hit] }));
    const url = `/plan?q=${encodeURIComponent('ماس')}`;
    await renderApp(fakeApi({ geocode }), { url, status: 'online', me: ONBOARDED, deps });
    // the phone's own result is there at once, the service's joins it
    expect(await screen.findByTestId('hit-node/729168345')).toBeTruthy();
    expect(geocode).not.toHaveBeenCalled();
    expect(await screen.findByTestId('hit-online-0')).toHaveTextContent('ماسالگیلان');
    expect(screen.getByTestId('hit-node/729168345')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('search-input'), 'ماسوله');
    await waitFor(() => expect(screen.queryByTestId('hit-online-0')).toBeNull());
    await act(async () => jest.advanceTimersByTime(1000)); // past the pause before an online search
    expect(geocode).toHaveBeenCalledTimes(1);
  });

  it('an online search that fails says so instead of "not found"', async () => {
    const geocode = jest.fn(async () => Promise.reject(new ApiError(502, 'search_unavailable')));
    const url = `/plan?q=${encodeURIComponent('رامسر')}`;
    await renderApp(fakeApi({ geocode }), { url, status: 'online', me: ONBOARDED });
    expect(await screen.findByText(/جست‌وجوی آنلاین جواب نداد/)).toBeTruthy();
    expect(screen.queryByText('پیدا نشد.')).toBeNull();
  });

  it('a tapped place shows what is known, and says when the fuel type is not', async () => {
    const { deps } = setup();
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    await screen.findByTestId('filter-fuel');
    const tap = (id: string) =>
      act(() =>
        screen
          .getByTestId('pois')
          .props.onPress({ nativeEvent: { features: [{ properties: { id } }] } }),
      );
    await tap('p1');
    expect(screen.getByText('نوع سوخت معلوم نیست.')).toBeTruthy();
    expect(screen.getByTestId('place-card')).toHaveTextContent(/تأییدنشده/);
    expect(screen.queryByTestId('call-place')).toBeNull();
    await tap('p2');
    expect(screen.getByTestId('call-place')).toBeTruthy();
  });

  it('«موقعیت من» goes there and follows once a position is known, and explains when it can not', async () => {
    const { deps } = setup();
    const allow = jest.fn(async () => true).mockResolvedValueOnce(false);
    let fix: ((r: Reading) => void) | undefined;
    const watch = (cb: (r: Reading) => void) => {
      fix = cb;
      return () => {};
    };
    await renderApp(fakeApi(), {
      url: '/map',
      status: 'offline',
      deps: { ...deps, positions: { allow, watch } },
    });
    const camera = () => screen.getByTestId('camera').props;
    await fireEvent.press(await screen.findByTestId('locate'));
    expect(await screen.findByText(/اجازه‌ی دسترسی به موقعیت/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('locate'));
    // MapLibre can't follow somebody it has not found yet
    expect(await screen.findByText(/دارم جایت را پیدا می‌کنم/)).toBeTruthy();
    expect(camera().trackUserLocation).toBeUndefined();
    expect(screen.queryByTestId('user-location')).toBeNull();
    await act(async () =>
      fix!({ lat: 37.2, lon: 49.3, t: 0, speedMps: 20, headingDeg: null, accuracyM: 5 }),
    );
    expect(await screen.findByTestId('speed')).toHaveTextContent(/۷۲/); // 20 m/s
    expect(camera()).toMatchObject({
      initialViewState: { center: [49.3, 37.2], zoom: 14 },
      trackUserLocation: 'course',
    });
  });

  it('an index from another app version is reported, not misread', async () => {
    const { deps } = setup(1);
    await renderApp(fakeApi(), { url: '/map', status: 'offline', deps });
    expect(await screen.findByText(/حذف کن و دوباره دانلود کن/)).toBeTruthy();
    expect(screen.getByTestId('maplibre')).toBeTruthy();
  });
});

describe('offline maps screen', () => {
  it('downloads, shows the space used, then deletes after a confirmation', async () => {
    const p = fakePack('v1', 2_000_000);
    const packs = createPackStore({
      disk: memoryDisk(),
      baseUrl: 'http://api',
      fetchImpl: rangeServer([p]).fetchImpl,
    });
    const api = fakeApi({ packs: jest.fn(async () => [p.pack]) });
    await renderApp(api, { url: '/packs', status: 'online', me: ONBOARDED, deps: { packs } });
    await fireEvent.press(await screen.findByTestId('download-test-area'));
    expect(await screen.findByTestId('show-test-area')).toBeTruthy();
    expect(screen.getByTestId('storage')).toHaveTextContent(/۲٫۰ مگابایت نقشه/);
    expect(screen.queryByTestId('download-test-area')).toBeNull();

    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await fireEvent.press(screen.getByTestId('remove-test-area'));
    expect(packs.getState().installed).toHaveLength(1); // not before the rider confirms
    await act(() => alert.mock.calls[0]![2]!.find((b) => b.text === 'حذف')!.onPress!());
    expect(await screen.findByTestId('download-test-area')).toBeTruthy();
    alert.mockRestore();
  });

  it('says what a pack covers and where it comes from before the download', async () => {
    const p = fakePack();
    const api = fakeApi({ packs: jest.fn(async () => [p.pack]) });
    await renderApp(api, { url: '/packs', status: 'online', me: ONBOARDED });
    expect(await screen.findByTestId('download-test-area')).toBeTruthy();
    expect(screen.getByTestId('coverage-test-area')).toHaveTextContent(p.pack.coverage.noteFa);
    expect(screen.getByTestId('source-test-area')).toHaveTextContent(p.pack.coverage.sourceFa);
  });

  it('a broken download keeps its bytes and offers to continue', async () => {
    const p = fakePack('v1', 2_000_000);
    let broken = true;
    const srv = rangeServer([p], (n) => {
      if (n === 2 && broken) throw new TypeError('offline');
    });
    const packs = createPackStore({
      disk: memoryDisk(),
      baseUrl: 'http://api',
      fetchImpl: srv.fetchImpl,
    });
    const api = fakeApi({ packs: jest.fn(async () => [p.pack]) });
    await renderApp(api, { url: '/packs', status: 'online', me: ONBOARDED, deps: { packs } });
    await fireEvent.press(await screen.findByTestId('download-test-area'));
    expect(await screen.findByText(/اتصال قطع شد/)).toBeTruthy();
    expect(screen.getByText('ادامه‌ی دانلود')).toBeTruthy();
    broken = false;
    await fireEvent.press(screen.getByTestId('download-test-area'));
    expect(await screen.findByTestId('show-test-area')).toBeTruthy();
  });

  it('offline, still lists the packs on the phone', async () => {
    const { deps } = setup();
    const api = fakeApi({
      packs: jest.fn(async () => {
        throw new ApiError(0, 'network');
      }),
    });
    await renderApp(api, { url: '/packs', status: 'offline', deps });
    expect(await screen.findByText(/بدون اینترنت کار می‌کنند/)).toBeTruthy();
    expect(screen.getByTestId('show-test-area')).toBeTruthy();
  });
});

describe('offline account', () => {
  const bike = {
    id: '00000000-0000-4000-8000-0000000000b1',
    nickname: 'آهو',
    tankL: 7.8,
    model: { make: 'Honda', model: 'CRF300L' },
  };

  it('shows the last known name and bike when launched without coverage', async () => {
    const cache = memoryCache({ me: ONBOARDED, bikes: [bike as never] });
    const api = fakeApi({ refresh: async () => 'unreachable' });
    await renderApp(api, { deps: { cache } });
    expect(await screen.findByText('سلام سارا')).toBeTruthy();
    expect(screen.getByTestId('active-bike')).toHaveTextContent(/آهو/);
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
  });

  it('sign-out wipes it', async () => {
    const saved: Awaited<ReturnType<AccountCache['load']>> = { me: null, bikes: null };
    const r = await renderApp(fakeApi({ me: jest.fn(async () => ONBOARDED) }), {
      deps: { cache: memoryCache(saved) },
    });
    await screen.findByText('سلام سارا');
    await waitFor(() => expect(saved.me).toMatchObject({ displayName: 'سارا' }));
    await fireEvent.press(screen.getByTestId('sign-out'));
    await waitFor(() => expect(r.getPathname()).toBe('/sign-in'));
    expect(saved).toEqual({ me: null, bikes: null });
  });
});
