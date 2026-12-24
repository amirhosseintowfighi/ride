import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import type * as ReactNative from 'react-native';
import { AppState } from 'react-native';
import { reconcileSession, useSession } from '../src/session/session';
import { fakeApi, ME, MODEL, ONBOARDED, renderApp } from '../test/helpers';

// the spike screen needs MapLibre + op-sqlite native modules; here we only test that it's reachable
jest.mock('../src/spike/SpikeScreen', () => {
  const { Text } = jest.requireActual<typeof ReactNative>('react-native');
  return { SpikeScreen: () => <Text testID="spike-screen">spike</Text> };
});

// Root cause of the M1 CI timeout: the tests themselves take 20–200 ms, but the FIRST render of
// the router tree lazily requires and Babel-transforms expo-router, react-navigation and the
// screens (~1.5 s here, >5 s on a cold 2-core CI runner). That cost landed inside whichever test
// ran first. Paying it once in `beforeAll` (30 s, this file only) keeps every test under the
// global 10 s limit, so a genuinely slow test still fails.
beforeAll(async () => {
  const warm = await renderApp(fakeApi({ refresh: async () => 'none' }));
  await screen.findByTestId('phone-input');
  await warm.unmount(); // RNTL auto-cleanup only runs after tests, not after beforeAll
}, 30_000);

describe('launch and session', () => {
  it('no stored session → sign-in; Persian-digit phone → verify → onboarding', async () => {
    const api = fakeApi({ refresh: async () => 'none' });
    const r = await renderApp(api);
    await fireEvent.changeText(await screen.findByTestId('phone-input'), '۰۹۱۲ ۱۲۳ ۴۵۶۷');
    await fireEvent.press(screen.getByTestId('phone-submit'));
    await waitFor(() => expect(r.getPathname()).toBe('/verify'));
    expect(r.getSearchParams()).toMatchObject({ phone: '+989121234567', resendAfterS: '60' });
    expect(api.requestOtp).toHaveBeenCalledWith('+989121234567');

    await fireEvent.changeText(screen.getByTestId('code-input'), '۱۲۳۴۵۶');
    await fireEvent.press(screen.getByTestId('code-submit'));
    await waitFor(() => expect(r.getPathname()).toBe('/profile'));
    expect(r.getSearchParams()).toMatchObject({ onboarding: '1' });
    expect(api.verifyOtp).toHaveBeenCalledWith('+989121234567', '123456');
  });

  it('valid stored session + complete profile → home', async () => {
    const r = await renderApp(fakeApi({ me: jest.fn(async () => ONBOARDED) }));
    expect(await screen.findByText('سلام سارا')).toBeTruthy();
    expect(r.getPathname()).toBe('/');
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('stored session but API unreachable → offline home, NOT sign-in (D-029)', async () => {
    const r = await renderApp(fakeApi({ refresh: async () => 'unreachable' }));
    expect(await screen.findByTestId('offline-banner')).toBeTruthy();
    expect(r.getPathname()).toBe('/');
    expect(screen.queryByTestId('phone-input')).toBeNull();
  });

  it('refresh token rejected by the API → sign-in', async () => {
    await renderApp(fakeApi({ refresh: async () => 'rejected' }));
    expect(await screen.findByTestId('phone-input')).toBeTruthy();
  });

  it('a deep link into the app while signed out lands on sign-in', async () => {
    const r = await renderApp(fakeApi(), { url: '/garage', status: 'signedOut' });
    expect(await screen.findByTestId('phone-input')).toBeTruthy();
    expect(r.getPathname()).toBe('/sign-in');
  });

  it('rejects an invalid number without calling the API', async () => {
    const api = fakeApi();
    await renderApp(api, { status: 'signedOut' });
    await fireEvent.changeText(await screen.findByTestId('phone-input'), '۱۲۳');
    await fireEvent.press(screen.getByTestId('phone-submit'));
    expect(await screen.findByText('شماره موبایل معتبر نیست.')).toBeTruthy();
    expect(api.requestOtp).not.toHaveBeenCalled();
  });

  it('offline → online: reconciles when the app returns to the foreground', async () => {
    const listeners: ((s: string) => void)[] = [];
    // replaced, not spied on: restoring a spy would break the stand-in of the jest preset
    const original = AppState.addEventListener;
    AppState.addEventListener = ((_type, fn) => {
      listeners.push(fn as (s: string) => void);
      return { remove: jest.fn() };
    }) as typeof AppState.addEventListener;
    try {
      let reachable = false;
      const api = fakeApi({
        refresh: async () => (reachable ? 'ok' : 'unreachable'),
        me: jest.fn(async () => ONBOARDED),
      });
      await renderApp(api);
      expect(await screen.findByTestId('offline-banner')).toBeTruthy();
      reachable = true;
      await act(async () => listeners.forEach((fn) => fn('active')));
      await waitFor(() => expect(useSession.getState().status).toBe('online'));
      expect(await screen.findByText('سلام سارا')).toBeTruthy();
      expect(screen.queryByTestId('offline-banner')).toBeNull();
    } finally {
      AppState.addEventListener = original;
    }
  });
});

describe('reconcileSession', () => {
  it.each([
    ['ok', 'online'],
    ['none', 'signedOut'],
    ['rejected', 'signedOut'],
    ['unreachable', 'offline'],
  ])('refresh %s → %s', async (refresh, expected) => {
    const onMe = jest.fn();
    expect(await reconcileSession(fakeApi({ refresh: async () => refresh }), onMe)).toBe(expected);
    expect(useSession.getState().status).toBe(expected);
    expect(onMe).toHaveBeenCalledTimes(expected === 'online' ? 1 : 0);
  });

  it('fresh tokens but /me fails → offline, not signed out', async () => {
    const api = fakeApi({ me: jest.fn(async () => Promise.reject(new Error('net'))) });
    expect(await reconcileSession(api, jest.fn())).toBe('offline');
  });
});

describe('profile', () => {
  it('requires weight and a contact, then saves a normalised payload and continues to the garage', async () => {
    const api = fakeApi();
    const r = await renderApp(api, { url: '/profile?onboarding=1', status: 'online', me: ME });
    await fireEvent.press(await screen.findByTestId('profile-save'));
    expect(await screen.findByText('وزن را بین ۳۰ تا ۲۵۰ کیلوگرم وارد کن.')).toBeTruthy();
    expect(screen.getByText('حداقل یک همراه اضطراری لازم است.')).toBeTruthy();
    expect(api.updateMe).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('weight-input'), '۸۲');
    await fireEvent.changeText(screen.getByTestId('contact-name-0'), ' مریم ');
    await fireEvent.changeText(screen.getByTestId('contact-phone-0'), '۰۹۳۵ ۱۱۱ ۲۲۳۳');
    await fireEvent.press(screen.getByTestId('profile-save'));
    await waitFor(() => expect(r.getPathname()).toBe('/garage'));
    expect(api.updateMe).toHaveBeenCalledWith({
      displayName: null,
      weightKg: 82,
      emergencyContacts: [{ name: 'مریم', phoneE164: '+989351112233' }],
    });
  });

  it('shows the phone error under the right contact row', async () => {
    const api = fakeApi();
    await renderApp(api, { url: '/profile', status: 'online', me: ME });
    await fireEvent.changeText(await screen.findByTestId('weight-input'), '80');
    await fireEvent.press(screen.getByTestId('add-contact'));
    await fireEvent.changeText(screen.getByTestId('contact-name-1'), 'علی');
    await fireEvent.changeText(screen.getByTestId('contact-phone-1'), '0912');
    await fireEvent.press(screen.getByTestId('profile-save'));
    expect(await screen.findByText('شماره موبایل معتبر نیست.')).toBeTruthy();
    expect(api.updateMe).not.toHaveBeenCalled();
  });
});

describe('garage', () => {
  it('adds a bike with luggage and a custom tank, then returns to the garage', async () => {
    const api = fakeApi();
    const r = await renderApp(api, { url: '/garage', status: 'online', me: ONBOARDED });
    await fireEvent.press(await screen.findByTestId('add-bike'));
    await waitFor(() => expect(r.getPathname()).toBe('/garage/new'));
    await fireEvent.press(await screen.findByLabelText('Honda CRF300L'));
    await fireEvent.press(screen.getByLabelText('وزن بار بیشتر'));
    await fireEvent.press(screen.getByLabelText('وزن بار بیشتر'));
    expect(screen.getByTestId('وزن بار-value')).toHaveTextContent('۱۰ کیلوگرم');
    await fireEvent(screen.getByTestId('custom-tank'), 'valueChange', true);
    expect(screen.getByTestId('حجم باک-value')).toHaveTextContent('۷٫۸ لیتر');
    await fireEvent.press(screen.getByLabelText('حجم باک بیشتر'));
    await fireEvent.press(screen.getByTestId('bike-save'));
    await waitFor(() => expect(r.getPathname()).toBe('/garage'));
    expect(api.addBike).toHaveBeenCalledWith({
      modelId: MODEL.id,
      nickname: null,
      luggageKg: 10,
      tankOverrideL: 8.3,
      odometerKm: null,
    });
  });

  it('asks for a model before saving', async () => {
    const api = fakeApi();
    await renderApp(api, { url: '/garage/new', status: 'online', me: ONBOARDED });
    await fireEvent.press(await screen.findByTestId('bike-save'));
    expect(await screen.findByText('مدل موتور را انتخاب کن.')).toBeTruthy();
    expect(api.addBike).not.toHaveBeenCalled();
  });
});

describe('device spike', () => {
  it('is reachable from sign-in without an account', async () => {
    const r = await renderApp(fakeApi({ refresh: async () => 'none' }));
    await fireEvent.press(await screen.findByTestId('open-spike'));
    await waitFor(() => expect(r.getPathname()).toBe('/spike'));
    expect(await screen.findByTestId('spike-screen')).toBeTruthy();
  });
});
