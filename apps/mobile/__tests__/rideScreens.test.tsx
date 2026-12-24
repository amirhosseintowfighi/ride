import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { getAppDeps } from '../src/AppContext';
import { ApiError } from '../src/api/client';
import { sosMessage } from '../src/safety/sms';
import { BIKE, fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { fixes, memoryRides } from '../test/rides';

const T0 = Date.UTC(2026, 11, 20, 10);
const online = { status: 'online' as const, me: ONBOARDED };
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const allowed = { allow: async () => true, watch: () => () => {} };
const withBike = () =>
  fakeApi({ me: jest.fn(async () => ONBOARDED), bikes: jest.fn(async () => [BIKE]) });

async function recorded(opts: object = {}) {
  const app = await renderApp(withBike(), {
    ...online,
    url: '/ride',
    deps: { positions: allowed, ...opts },
  });
  await waitFor(() => expect(screen.queryByText(/موتوری در گاراژ نیست/)).toBeNull());
  await press('ride-start');
  await screen.findByTestId('ride-screen');
  const id = app.rides.active()!.id;
  const write = async (lines: string[]) => {
    lines.forEach((l) => app.tracker.append(app.rides.logPath(id), l));
    await act(() => getAppDeps().recorder.getState().sync());
  };
  return { ...app, id, write };
}

describe('recording', () => {
  it('waits for the GPS, shows the numbers, saves after two taps and opens the ride', async () => {
    const { write, rides } = await recorded();
    expect(screen.getByTestId('ride-waiting')).toBeTruthy();
    await write(fixes(Date.now() - 600_000, 600));
    expect(screen.getByTestId('ride-distance')).toHaveTextContent('۱۲ کیلومتر');
    expect(screen.getByTestId('ride-avg')).toHaveTextContent('۷۲');
    expect(screen.getByTestId('ride-gain')).toHaveTextContent(/۲[۰-۹]{2} متر/);
    expect(screen.getByTestId('ride-fuel')).toHaveTextContent(/۰٫[۰-۹] لیتر/);
    expect(screen.getByText('کالیبره نشده')).toBeTruthy();
    await press('ride-finish');
    expect(rides.list()).toHaveLength(0);
    await press('ride-finish');
    expect(await screen.findByTestId('saved-ride')).toBeTruthy();
    expect(screen.getByTestId('elevation-chart')).toBeTruthy();
    expect(screen.getByTestId('route-line').props.data.geometry.type).toBe('MultiLineString');
    expect(screen.getByTestId('saved-fuel')).toHaveTextContent(/تا .* لیتر · کالیبره نشده/);
  });

  it('pause and resume', async () => {
    const { write } = await recorded();
    await write(fixes(Date.now() - 60_000, 60));
    await press('ride-pause');
    expect(await screen.findByTestId('ride-paused')).toBeTruthy();
    await press('ride-resume');
    await waitFor(() => expect(screen.queryByTestId('ride-paused')).toBeNull());
  });

  it('says when the clock has stopped after three minutes of standing', async () => {
    const { write } = await recorded();
    const t = Date.now() - 400_000;
    await write([...fixes(t, 100), ...fixes(t + 100_000, 200, 0, 2000)]);
    expect(screen.getByTestId('ride-stopped')).toBeTruthy();
  });

  it('nothing ridden: says so and saves nothing', async () => {
    const { rides } = await recorded();
    await press('ride-finish');
    await press('ride-finish');
    expect(await screen.findByTestId('ride-empty')).toBeTruthy();
    expect(rides.list()).toEqual([]);
  });

  it('no location permission: no recording', async () => {
    const { tracker } = await renderApp(withBike(), { ...online, url: '/ride' });
    await press('ride-start');
    expect(await screen.findByText(/بدون اجازه‌ی موقعیت/)).toBeTruthy();
    expect(tracker.native.start).not.toHaveBeenCalled();
  });
});

describe('a saved ride', () => {
  it('shares the picture and a GPX with the whole track, and can be deleted', async () => {
    const { write, id, rides } = await recorded();
    const from = Date.now() - 300_000;
    await write(fixes(from, 300));
    await press('ride-finish');
    await press('ride-finish');
    await screen.findByTestId('saved-ride');
    const { share } = getAppDeps();
    await press('share-card');
    expect(share.picture).toHaveBeenCalledTimes(1);
    await press('share-gpx');
    await waitFor(() => expect(share.text).toHaveBeenCalled());
    const [name, gpx, mime] = (share.text as jest.Mock).mock.calls[0];
    expect(name).toMatch(/^rekab-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.gpx$/);
    expect(mime).toBe('application/gpx+xml');
    expect(gpx.match(/<trkpt /g).length).toBeGreaterThan(295);
    await press('delete-ride');
    expect(rides.get(id)).not.toBeNull();
    await press('delete-ride');
    expect(rides.get(id)).toBeNull();
    expect(await screen.findByTestId('rides-screen')).toBeTruthy();
  });

  it('is listed; an empty list says so', async () => {
    await renderApp(withBike(), { ...online, url: '/rides', deps: { rides: memoryRides() } });
    expect(await screen.findByText('هنوز سفری ثبت نکرده‌ای.')).toBeTruthy();
  });
});

describe('SOS', () => {
  const here = {
    allow: async () => true,
    watch: (cb: (r: never) => void) => {
      cb({ lat: 36.12345, lon: 51.2, t: Date.now(), accuracyM: 8 } as never);
      return () => {};
    },
  };
  const offline = { status: 'offline' as const, me: ONBOARDED, url: '/sos' };

  it('offline: Persian coordinates, and one tap opens the SMS app with everything filled in', async () => {
    await renderApp(fakeApi({ refresh: async () => 'unreachable' }), {
      ...offline,
      deps: { positions: here },
    });
    expect(await screen.findByTestId('sos-lat')).toHaveTextContent('۳۶٫۱۲۳۴۵');
    expect(screen.getByTestId('sos-lon')).toHaveTextContent('۵۱٫۲۰۰۰۰');
    expect(screen.getByTestId('sos-limits')).toBeTruthy();
    await press('sos-sms');
    expect(getAppDeps().sms.open).toHaveBeenCalledWith(
      ['+989351112233'],
      'سارا هستم. کمک لازم دارم. جای من:\n36.12345,51.20000',
    );
  });

  it('no SMS app: says what to do instead', async () => {
    await renderApp(withBike(), {
      ...offline,
      deps: { positions: here, sms: { open: async () => false } },
    });
    await press('sos-sms');
    expect(await screen.findByText(/برنامه‌ی پیامک باز نشد/)).toBeTruthy();
  });

  it('without a position the message can still go out, and the screen is honest', async () => {
    await renderApp(withBike(), { ...offline, deps: { positions: allowed } });
    expect(screen.getByTestId('sos-no-place')).toBeTruthy();
    await press('sos-sms');
    expect((getAppDeps().sms.open as jest.Mock).mock.calls[0][1]).toContain('پیدا نکرد');
  });

  it('no contacts: the SMS button is off, the emergency numbers work', async () => {
    const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderApp(withBike(), {
      ...offline,
      me: { ...ONBOARDED, emergencyContacts: [] },
      deps: { positions: here },
    });
    expect(screen.getByTestId('sos-sms').props.accessibilityState.disabled).toBe(true);
    await press('sos-call-115');
    expect(dial).toHaveBeenCalledWith('tel:115');
  });

  it('an old position is marked in the message', () => {
    const text = sosMessage(null, { lat: 36, lon: 51, t: T0, accuracyM: 5 }, T0 + 25 * 60_000);
    expect(text).toBe('کمک لازم دارم. جای من (۲۵ دقیقه پیش):\n36.00000,51.00000');
  });
});

describe('fill-ups', () => {
  const fill = async (liters: string, km: string) => {
    await fireEvent.changeText(screen.getByTestId('fill-liters'), liters);
    await fireEvent.changeText(screen.getByTestId('fill-odometer'), km);
    await press('fill-save');
  };

  it('Persian digits go to the account; the bike shows its new state', async () => {
    const bike = {
      ...BIKE,
      calibration: { factor: 1.1, n: 2, km: 400, spread: 0.02, calibrated: true },
    };
    const api = fakeApi({
      bikes: jest.fn(async () => [BIKE]),
      putFuelLog: jest.fn(async () => ({ bike, logs: [] })),
    });
    await renderApp(api, { ...online, url: '/fuel' });
    expect(await screen.findByTestId('calibration')).toHaveTextContent(/کالیبره نشده/);
    await fill('۷٫۵', '۱۲۳۴۵');
    await waitFor(() => expect(api.putFuelLog).toHaveBeenCalled());
    expect((api.putFuelLog as jest.Mock).mock.calls[0][2]).toMatchObject({
      liters: 7.5,
      odometerKm: 12_345,
      fullTank: true,
    });
    await waitFor(() => expect(screen.getByTestId('calibration')).toHaveTextContent(/۱۰٪ بیشتر/));
  });

  it('typing mistakes are caught before they are saved', async () => {
    const api = fakeApi({ bikes: jest.fn(async () => [{ ...BIKE, odometerKm: 5000 }]) });
    await renderApp(api, { ...online, url: '/fuel' });
    await screen.findByTestId('fill-liters');
    await fill('75', '4000');
    expect(screen.getByText(/لیتر باید بین/)).toBeTruthy();
    expect(screen.getByText(/از دفعه‌ی قبل/)).toBeTruthy();
    expect(api.putFuelLog).not.toHaveBeenCalled();
  });

  it('the network fails: the fill-up waits on the phone', async () => {
    const api = fakeApi({
      bikes: jest.fn(async () => [BIKE]),
      putFuelLog: jest.fn(async () => {
        throw new ApiError(0, 'network');
      }),
    });
    await renderApp(api, { ...online, url: '/fuel' });
    await screen.findByTestId('fill-liters');
    await fill('7', '100');
    expect(await screen.findByTestId('pending-fill')).toHaveTextContent(/منتظر اینترنت/);
  });
});

it('the safety notice comes first, once', async () => {
  const accept = jest.fn();
  await renderApp(withBike(), { ...online, deps: { notice: { accepted: () => false, accept } } });
  expect(await screen.findByTestId('safety-notice')).toBeTruthy();
  await press('accept-notice');
  expect(accept).toHaveBeenCalled();
  expect(await screen.findByTestId('open-sos')).toBeTruthy();
});
