import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { ApiError } from '../src/api/client';
import { createPackStore } from '../src/packs/store';
import { useDraft } from '../src/trips/draft';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { fakePack, memoryDisk } from '../test/packs';
import { BIKE_ID, fakePlan, fakeTrip, memoryTrips, TRIP_ID } from '../test/trip';

const BIKE = {
  id: BIKE_ID,
  modelId: BIKE_ID,
  model: { make: 'Honda', model: 'CRF300L', yearFrom: 2021, tankL: 8 },
  nickname: null,
  odometerKm: null,
  luggageKg: 0,
  tankOverrideL: null,
  tankL: 8,
  calibrationN: 0,
};
const A = { name: 'فومن', lat: 37, lon: 49 };
const B = { name: 'رشت', lat: 37, lon: 50 };
const online = { status: 'online' as const, me: ONBOARDED };
const text = (id: string) => screen.getByTestId(id);

function withPack() {
  const { pack, content } = fakePack();
  const disk = memoryDisk();
  for (const f of pack.files) disk.partial(pack, f.name).append(content[f.name]);
  disk.commit(pack);
  return createPackStore({ disk, baseUrl: 'http://api' });
}

beforeEach(() => act(() => useDraft.getState().reset()));

describe('planning', () => {
  it('needs two points, then sends the options, bike and fuel in eighths', async () => {
    const plan = fakePlan();
    const api = fakeApi({
      bikes: jest.fn(async () => [BIKE]),
      planTrip: jest.fn(async () => plan),
    });
    await renderApp(api, { ...online, url: '/plan' });
    expect((await screen.findByTestId('make-plan')).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await act(() => useDraft.getState().setPoints([A, B]));
    expect(screen.getByText('فومن')).toBeTruthy();
    await screen.findByText('پر'); // the bike is loaded, tank full
    await fireEvent.press(screen.getByTestId('option-curvy'));
    await fireEvent.press(screen.getByTestId('option-unpaved-avoid'));
    await fireEvent.press(screen.getByTestId('option-highways'));
    await fireEvent.press(screen.getByLabelText('بنزین الان کمتر'));
    await fireEvent.press(screen.getByLabelText('بنزین الان کمتر'));
    expect(screen.getByText('۶ از ۸')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('option-passenger'));
    await fireEvent.press(screen.getByTestId('make-plan'));
    expect(api.planTrip).toHaveBeenCalledWith({
      waypoints: [
        { lat: 37, lon: 49 },
        { lat: 37, lon: 50 },
      ],
      options: { preferCurvy: true, unpaved: 'avoid', avoidHighways: true },
      bikeId: BIKE_ID,
      startFuelL: 6,
      passengerKg: 70,
      departAt: null,
      pick: 0,
    });
    expect(await screen.findByTestId('trip-view')).toBeTruthy();
  });

  it('points can be removed and turned around', async () => {
    await renderApp(fakeApi(), { ...online, url: '/plan' });
    await act(() => useDraft.getState().setPoints([A, B]));
    await fireEvent.press(screen.getByTestId('reverse-points'));
    expect(useDraft.getState().points.map((p) => p.name)).toEqual(['رشت', 'فومن']);
    await fireEvent.press(screen.getByTestId('remove-point-0'));
    expect(useDraft.getState().points.map((p) => p.name)).toEqual(['فومن']);
  });

  it('a point can be where the rider is', async () => {
    await renderApp(fakeApi(), { ...online, url: '/plan', deps: { packs: withPack() } });
    await fireEvent.press(await screen.findByTestId('add-here'));
    await waitFor(() =>
      expect(useDraft.getState().points).toEqual([{ name: 'جای فعلی من', lat: 37.28, lon: 49.58 }]),
    );
  });

  it('offline without a map on the phone, adding a point leads to the maps', async () => {
    const r = await renderApp(fakeApi(), { status: 'offline', me: ONBOARDED, url: '/plan' });
    await fireEvent.press(await screen.findByTestId('add-point'));
    expect(r.getPathname()).toBe('/packs');
  });

  it('online search finds what the phone does not have, once typing pauses', async () => {
    const hit = { name: 'رامسر', region: 'مازندران', lat: 36.9, lon: 50.66 };
    const geocode = jest.fn(async () => ({ provider: 'neshan', hits: [hit] }));
    await renderApp(fakeApi({ geocode }), { ...online, url: '/plan' });
    await fireEvent.press(await screen.findByTestId('add-point'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'رام');
    await fireEvent.changeText(screen.getByTestId('search-input'), 'رامسر');
    expect(await screen.findByText('مازندران')).toBeTruthy();
    expect(geocode.mock.calls).toEqual([['رامسر']]);
    await fireEvent.press(screen.getByTestId('hit-online-0'));
    expect(useDraft.getState().points).toEqual([{ name: 'رامسر', lat: 36.9, lon: 50.66 }]);
  });
  it('demo results are labelled', async () => {
    const hit = { name: 'رامسر', region: 'مازندران', lat: 36.9, lon: 50.66 };
    const geocode = jest.fn(async () => ({ provider: 'mock', hits: [hit] }));
    await renderApp(fakeApi({ geocode }), { ...online, url: '/plan' });
    await fireEvent.press(await screen.findByTestId('add-point'));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'رامسر');
    expect(await screen.findByText(/فقط برای نمایش/)).toBeTruthy();
  });

  it('offline: says a new route is not possible, keeps the draft, does not call the API', async () => {
    const api = fakeApi({ planTrip: jest.fn() });
    await renderApp(api, { status: 'offline', me: ONBOARDED, url: '/plan' });
    await act(() => useDraft.getState().setPoints([A, B]));
    expect(await screen.findByText(/مسیر تازه آفلاین ممکن نیست/)).toBeTruthy();
    expect(text('make-plan').props.accessibilityState).toMatchObject({ disabled: true });
    expect(api.planTrip).not.toHaveBeenCalled();
    expect(useDraft.getState().points).toHaveLength(2);
  });

  it.each([
    ['only_motorway_routes', /آزادراه/],
    ['routing_unavailable', /سرویس مسیریابی/],
    ['route_too_short', /خیلی نزدیک/],
  ])('%s is explained', async (code, message) => {
    const api = fakeApi({ planTrip: jest.fn(async () => Promise.reject(new ApiError(422, code))) });
    await renderApp(api, { ...online, url: '/plan' });
    await act(() => useDraft.getState().setPoints([A, B]));
    await fireEvent.press(screen.getByTestId('make-plan'));
    expect(await screen.findByText(message)).toBeTruthy();
  });
});

describe('a planned trip', () => {
  const show = async (plan = fakePlan(), over = {}) => {
    const api = fakeApi({ planTrip: jest.fn(async () => plan), ...over });
    const trips = memoryTrips();
    const r = await renderApp(api, { ...online, url: '/plan', deps: { trips, packs: withPack() } });
    await act(() => useDraft.getState().setPoints([A, B]));
    await fireEvent.press(screen.getByTestId('make-plan'));
    await screen.findByTestId('trip-view');
    return { api, trips, ...r };
  };

  it('shows distance, time, difficulty with reasons, and labels every mock part', async () => {
    await show();
    expect(text('trip-distance')).toHaveTextContent('۱۰۰ کیلومتر');
    expect(text('trip-duration')).toHaveTextContent('۲ ساعت');
    expect(text('trip-difficulty')).toHaveTextContent('۴٫۵ از ۱۰');
    expect(text('factor-curvature')).toHaveTextContent(/پیچ/);
    expect(text('factor-unpaved')).toHaveTextContent(/نامشخص/);
    for (const w of ['mock_geometry', 'mock_elevation', 'mock_weather'])
      expect(text(`warning-${w}`)).toBeTruthy();
    expect(text('elevation-chart')).toBeTruthy();
    expect(text('trip-elevation')).toHaveTextContent(/۱٬۰۰۰ متر/);
  });

  it('safety first, then the answer; other notes come after it', async () => {
    await show(fakePlan({ warnings: ['surface_unknown', 'mock_weather', 'motorway_unchecked'] }));
    const tree = JSON.stringify(screen.toJSON());
    const order = [
      'warning-motorway_unchecked',
      'trip-distance',
      'trip-difficulty',
      'warning-surface_unknown',
      'warning-mock_weather',
    ].map((id) => tree.indexOf(`"${id}"`));
    expect(order[0]).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('draws the route on the downloaded map', async () => {
    await show();
    const line = screen.getByTestId('route-line').props.data;
    expect(line.geometry.coordinates).toHaveLength(11);
  });

  it('«ترجیح اعمال نشد» with the regions that do have road data', async () => {
    await show(fakePlan({ preference: 'no_road_data' }));
    expect(text('preference-note')).toHaveTextContent(/ترجیح اعمال نشد/);
    expect(text('preference-note')).toHaveTextContent(/گیلان/);
  });
  it('credits real sources, and only those', async () => {
    const providers = { ...fakePlan().providers, routing: 'neshan', weather: 'open-meteo' };
    await show(fakePlan({ providers, warnings: ['motorway_unchecked'] }));
    expect(text('credits')).toHaveTextContent(/نشان.*Open-Meteo/s);
    expect(text('credits')).not.toHaveTextContent(/Copernicus/);
    expect(text('warning-motorway_unchecked')).toHaveTextContent(/آزادراه/);
  });
  it('no region at all is said plainly; an applied preference shows no note', async () => {
    await show(
      fakePlan({
        preference: 'no_road_data',
        roads: { knownShare: 0, unpavedShare: null, trunkShare: null, regions: [] },
      }),
    );
    expect(text('preference-note')).toHaveTextContent(/هنوز برای هیچ استانی/);
    expect(text('preference-note')).not.toHaveTextContent(/گیلان/);
  });
  it('applied preference: no note', async () => {
    await show(fakePlan({ preference: 'yes' }));
    expect(screen.queryByTestId('preference-note')).toBeNull();
  });

  it('fuel: a range, the uncalibrated badge, and km left after the ride', async () => {
    await show();
    expect(text('fuel-range')).toHaveTextContent(/۴ تا ۵ لیتر/);
    expect(text('fuel-uncalibrated')).toHaveTextContent(/کالیبره نشده/);
    expect(text('fuel-after')).toHaveTextContent(/۳۶ کیلومتر/);
  });

  it('less fuel: stops are planned again on the phone, without the API', async () => {
    const { api } = await show();
    // 8 L → 4 L: 5 L needed, so a stop at 50 km
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByLabelText('بنزین در شروع کمتر'));
    expect(text('fuel-stop-s1')).toHaveTextContent(/پمپ‌بنزین فومن/);
    expect(text('fuel-stop-s1')).toHaveTextContent(/تخمینی/);
    expect(text('fuel-stop-s1')).toHaveTextContent(/نوع سوخت معلوم نیست/);
    // 2 L: 0.8 L above the reserve = 16 km, the station is at 50 km
    for (let i = 0; i < 2; i++) await fireEvent.press(screen.getByLabelText('بنزین در شروع کمتر'));
    expect(text('fuel-problem')).toHaveTextContent(/۱۶ کیلومتر/);
    expect(text('fuel-problem')).toHaveTextContent(/در داده‌های ما/);
    expect(api.planTrip).toHaveBeenCalledTimes(1);
  });

  it('without a bike there is no invented fuel plan', async () => {
    await show(fakePlan({ fuel: null }));
    expect(screen.queryByTestId('fuel-range')).toBeNull();
    expect(screen.getByText(/موتورت را به گاراژ اضافه کن/)).toBeTruthy();
  });

  it('weather: score, reasons, alert with its stretch, and the age of the forecast', async () => {
    await show();
    expect(text('weather-score')).toHaveTextContent(/۷۴/);
    expect(text('alert-gust')).toHaveTextContent(/۲۰ تا ۴۰/);
    expect(text('alert-gust')).toHaveTextContent(/۶۵/);
    expect(text('weather-age')).toBeTruthy();
  });
  it('no forecast: says so', async () => {
    await show(
      fakePlan({
        weather: { ...fakePlan().weather!, score: null, alerts: [] },
        warnings: ['weather_beyond_forecast'],
      }),
    );
    expect(screen.queryByTestId('weather-score')).toBeNull();
    expect(text('warning-weather_beyond_forecast')).toBeTruthy();
  });

  it('another alternative is planned in full when picked', async () => {
    const alt = fakePlan().alternatives[0]!;
    const { api } = await show(fakePlan({ alternatives: [alt, { ...alt, distanceM: 130_000 }] }));
    await fireEvent.press(text('alternative-1'));
    await waitFor(() =>
      expect(api.planTrip).toHaveBeenLastCalledWith(expect.objectContaining({ pick: 1 })),
    );
  });

  it('saves to the account and to the phone', async () => {
    const saveTrip = jest.fn(async (id: string, b: { title: string }) =>
      fakeTrip({ id, title: b.title }),
    );
    const { trips, getPathname } = await show(fakePlan(), { saveTrip });
    await fireEvent.changeText(screen.getByLabelText('اسم سفر'), 'جمعه');
    await fireEvent.press(text('save-trip'));
    await waitFor(() => expect(trips.list()).toHaveLength(1));
    expect(saveTrip).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f-]{36}$/), {
      planId: fakePlan().planId,
      title: 'جمعه',
    });
    await waitFor(() => expect(getPathname()).toBe(`/trips/${trips.list()[0]!.id}`));
  });

  it('a failed save keeps the plan, and the retry uses the same id', async () => {
    const saveTrip = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'network'))
      .mockImplementation(async (id: string) => fakeTrip({ id }));
    const { trips } = await show(fakePlan(), { saveTrip });
    await fireEvent.press(text('save-trip'));
    expect(await screen.findByText(/اینترنت در دسترس نیست/)).toBeTruthy();
    expect(trips.list()).toHaveLength(0);
    await fireEvent.press(text('save-trip'));
    await waitFor(() => expect(trips.list()).toHaveLength(1));
    expect(saveTrip.mock.calls[0]![0]).toBe(saveTrip.mock.calls[1]![0]);
  });
});

describe('saved trips', () => {
  it('offline: lists and opens trips from the phone alone', async () => {
    const api = fakeApi({ trips: jest.fn(async () => Promise.reject(new ApiError(0, 'network'))) });
    const r = await renderApp(api, {
      status: 'offline',
      me: ONBOARDED,
      url: '/trips',
      deps: { trips: memoryTrips([fakeTrip()]) },
    });
    await fireEvent.press(await screen.findByTestId(`trip-${TRIP_ID}`));
    expect(r.getPathname()).toBe(`/trips/${TRIP_ID}`);
    expect(text('trip-distance')).toHaveTextContent('۱۰۰ کیلومتر');
    expect(text('elevation-chart')).toBeTruthy();
    // still re-plans fuel
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByLabelText('بنزین در شروع کمتر'));
    expect(text('fuel-stop-s1')).toBeTruthy();
    // needs the server
    expect(screen.queryByTestId('share-trip')).toBeNull();
  });

  it('an empty list says so', async () => {
    await renderApp(fakeApi({ trips: jest.fn(async () => []) }), { ...online, url: '/trips' });
    expect(await screen.findByText(/هنوز سفری ذخیره نکرده‌ای/)).toBeTruthy();
  });

  it('a trip saved on another phone is offered and kept once opened', async () => {
    const { plan: _, ...summary } = fakeTrip();
    const trips = memoryTrips();
    const api = fakeApi({
      trips: jest.fn(async () => [summary]),
      trip: jest.fn(async () => fakeTrip()),
    });
    await renderApp(api, { ...online, url: '/trips', deps: { trips } });
    expect(await screen.findByText(/روی این گوشی نیست/)).toBeTruthy();
    await fireEvent.press(text(`trip-${TRIP_ID}`));
    await screen.findByTestId('trip-view');
    expect(trips.get(TRIP_ID)).toEqual(fakeTrip());
  });

  it('shares a link after saying what it shows', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const api = fakeApi({ shareTrip: jest.fn(async () => 'abcDEF123456') });
    await renderApp(api, {
      ...online,
      url: `/trips/${TRIP_ID}`,
      deps: { trips: memoryTrips([fakeTrip()]) },
    });
    expect(await screen.findByText(/شروع و پایان مسیر/)).toBeTruthy();
    await fireEvent.press(text('share-trip'));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({ message: 'فومن تا رشت\nhttp://api/t/abcDEF123456' }),
    );
  });

  it('a shared trip can be unshared', async () => {
    const trips = memoryTrips([fakeTrip({ shareSlug: 'abcDEF123456' })]);
    const api = fakeApi({ unshareTrip: jest.fn(async () => {}) });
    await renderApp(api, { ...online, url: `/trips/${TRIP_ID}`, deps: { trips } });
    await fireEvent.press(await screen.findByTestId('unshare-trip'));
    await waitFor(() => expect(trips.get(TRIP_ID)!.shareSlug).toBeNull());
  });

  it('delete asks first, then removes it from the account and the phone', async () => {
    const trips = memoryTrips([fakeTrip()]);
    const api = fakeApi({ deleteTrip: jest.fn(async () => {}), trips: jest.fn(async () => []) });
    await renderApp(api, { ...online, url: `/trips/${TRIP_ID}`, deps: { trips } });
    await fireEvent.press(await screen.findByTestId('delete-trip'));
    expect(api.deleteTrip).not.toHaveBeenCalled();
    await fireEvent.press(text('confirm-delete'));
    await waitFor(() => expect(trips.list()).toHaveLength(0));
    expect(api.deleteTrip).toHaveBeenCalledWith(TRIP_ID);
  });

  it('signing out removes the trips from the phone', async () => {
    const trips = memoryTrips([fakeTrip()]);
    await renderApp(fakeApi(), { ...online, url: '/', deps: { trips } });
    await fireEvent.press(await screen.findByTestId('sign-out'));
    await waitFor(() => expect(trips.list()).toHaveLength(0));
  });
});
