import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Vibration } from 'react-native';
import { getAppDeps } from '../src/AppContext';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';

const online = { status: 'online' as const, me: ONBOARDED };
const allowed = { allow: async () => true, watch: () => () => {} };
const T0 = Date.UTC(2026, 11, 20, 10);

afterEach(() => jest.useRealTimers());

async function riding(on: boolean) {
  jest.useFakeTimers({ now: T0 });
  let shake: ((g: number) => void) | null = null;
  const stop = jest.fn();
  const app = await renderApp(fakeApi({ me: jest.fn(async () => ONBOARDED) }), {
    ...online,
    url: '/ride',
    deps: {
      positions: allowed,
      shake: {
        watch: (cb) => {
          shake = cb;
          return stop;
        },
      },
      crashSetting: { enabled: () => on, set: jest.fn() },
    },
  });
  await fireEvent.press(screen.getByTestId('ride-start'));
  await screen.findByTestId('ride-screen');
  const path = app.rides.logPath(app.rides.active()!.id);
  /** `s` seconds with one fix and one reading each */
  const pass = async (s: number, mps: number, g: number) => {
    for (let i = 0; i < s; i++) {
      jest.setSystemTime(Date.now() + 1000);
      app.tracker.append(path, `F ${Date.now()} 36.000000 51.000000 - 4.0 ${mps.toFixed(2)} -`);
      await act(async () => {
        await getAppDeps().recorder.getState().sync();
        shake?.(i === 0 ? g : 1);
      });
    }
  };
  return { ...app, pass, watching: () => shake !== null, stop };
}

it('a crash during a ride opens the countdown, and only when it is switched on', async () => {
  const on = await riding(true);
  await on.pass(5, 15, 1);
  await on.pass(17, 0, 6);
  expect(await screen.findByTestId('crash-screen')).toBeTruthy();
});
it('switched off, the sensor is not even read', async () => {
  const off = await riding(false);
  expect(off.watching()).toBe(false);
});

describe('the countdown', () => {
  it('«خوبم» stops it and the vibration', async () => {
    const cancel = jest.spyOn(Vibration, 'cancel');
    await renderApp(fakeApi(), { ...online, url: '/crash' });
    expect(screen.getByTestId('crash-left')).toHaveTextContent('۳۰');
    await fireEvent.press(screen.getByTestId('crash-cancel'));
    await waitFor(() => expect(screen.queryByTestId('crash-screen')).toBeNull());
    expect(cancel).toHaveBeenCalled();
    expect(screen.queryByTestId('sos-screen')).toBeNull();
  });
  it('after 30 seconds it opens SOS and sends nothing by itself', async () => {
    jest.useFakeTimers({ now: T0 });
    await renderApp(fakeApi(), { ...online, url: '/crash', deps: { positions: allowed } });
    await act(() => jest.advanceTimersByTimeAsync(29_000));
    expect(screen.getByTestId('crash-left')).toHaveTextContent('۱');
    await act(() => jest.advanceTimersByTimeAsync(1500));
    expect(screen.getByTestId('sos-screen')).toBeTruthy();
    expect(getAppDeps().sms.open).not.toHaveBeenCalled();
  });
});

it('the battery guide opens from the ride screen', async () => {
  await renderApp(fakeApi(), { ...online, url: '/ride' });
  await fireEvent.press(screen.getByTestId('open-battery'));
  expect(await screen.findByTestId('battery-mine')).toBeTruthy();
});
