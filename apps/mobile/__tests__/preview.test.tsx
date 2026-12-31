import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { withPreview } from '../app.config';
import appJson from '../app.json';
import { checkServer, createServerSetting, parseServer } from '../src/preview/server';
import { useSession } from '../src/session/session';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { fakeTrip, TRIP_ID } from '../test/trip';

const MARK = 'نسخهٔ آزمایشی — دادهٔ نمایشی';
const setting = (start = 'http://10.0.2.2:4000') => {
  let url = start;
  return { url: () => url, set: jest.fn((u: string) => void (url = u)) };
};
const answer = (body: unknown, ok = true) =>
  jest.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

afterEach(() => {
  delete process.env.EXPO_PUBLIC_PREVIEW;
  jest.restoreAllMocks();
});

describe('the address a tester types', () => {
  it.each([
    ['192.168.1.5', 'http://192.168.1.5:4000'],
    ['۱۹۲.۱۶۸.۱.۵', 'http://192.168.1.5:4000'],
    ['192.168.1.5:4100', 'http://192.168.1.5:4100'],
    [' http://192.168.1.5:4000/ ', 'http://192.168.1.5:4000'],
    ['HTTP://My-PC:4000', 'http://my-pc:4000'],
    ['https://api.example.com', 'https://api.example.com'],
    ['http://192.168.1.5', 'http://192.168.1.5:4000'],
  ])('%s → %s', (typed, url) => expect(parseServer(typed)).toBe(url));
  it.each(['', '   ', 'a b', 'ftp://192.168.1.5', 'javascript:alert(1)', 'http://u:p@host'])(
    'refuses «%s»',
    (typed) => expect(parseServer(typed)).toBeNull(),
  );
});

describe('the connection test', () => {
  it('only our own API counts, not any page that answers', async () => {
    expect(await checkServer('http://a:4000', answer({ status: 'ok', providers: {} }))).toBe(true);
    expect(await checkServer('http://a:3000', answer({ hello: 1 }))).toBe(false);
    expect(await checkServer('http://a:4000', answer({ status: 'ok' }, false))).toBe(false);
    const down = jest.fn(async () => Promise.reject(new Error('x'))) as unknown as typeof fetch;
    expect(await checkServer('http://a:4000', down)).toBe(false);
  });
});

it('outside a preview build a saved address is never used', () => {
  const file = { text: 'http://evil:1', exists: true };
  const store = { read: () => file.text, write: jest.fn() };
  expect(createServerSetting(store).url()).toBe('http://10.0.2.2:4000');
  process.env.EXPO_PUBLIC_PREVIEW = '1';
  expect(createServerSetting(store).url()).toBe('http://evil:1');
});

describe('sign-in', () => {
  it('a normal build has no address field, no mark and never asks for the code', async () => {
    const api = fakeApi({ refresh: async () => 'none', previewCode: jest.fn() });
    await renderApp(api);
    await fireEvent.changeText(await screen.findByTestId('phone-input'), '09121234567');
    expect(screen.queryByTestId('server-input')).toBeNull();
    expect(screen.queryByText(MARK)).toBeNull();
    await fireEvent.press(screen.getByTestId('phone-submit'));
    await screen.findByTestId('code-input');
    expect(api.previewCode).not.toHaveBeenCalled();
  });

  it('a preview build: the address is tested and kept, the code is on the screen', async () => {
    process.env.EXPO_PUBLIC_PREVIEW = '1';
    globalThis.fetch = answer({ status: 'ok', providers: {} });
    const server = setting();
    const api = fakeApi({
      refresh: async () => 'none',
      previewCode: jest.fn(async () => '123456'),
    });
    await renderApp(api, { deps: { server } });
    const input = await screen.findByLabelText('آدرس سرور');
    expect(input.props.value).toBe('http://10.0.2.2:4000');
    expect(screen.getByText(MARK)).toBeTruthy();
    await fireEvent.changeText(input, '192.168.1.5');
    await fireEvent.press(screen.getByTestId('server-save'));
    expect(await screen.findByText('وصل شد.')).toBeTruthy();
    expect(server.set).toHaveBeenCalledWith('http://192.168.1.5:4000');

    await fireEvent.changeText(screen.getByTestId('phone-input'), '09121234567');
    await fireEvent.press(screen.getByTestId('phone-submit'));
    expect(await screen.findByText('کد نمایشی: ۱۲۳۴۵۶')).toBeTruthy();
    expect(api.previewCode).toHaveBeenCalledWith('+989121234567');
  });

  it('an address typed but not saved is still the one the code is asked from', async () => {
    process.env.EXPO_PUBLIC_PREVIEW = '1';
    const server = setting();
    const api = fakeApi({ refresh: async () => 'none', previewCode: jest.fn(async () => '1') });
    await renderApp(api, { deps: { server } });
    await fireEvent.changeText(await screen.findByTestId('server-input'), '192.168.1.5');
    await fireEvent.changeText(screen.getByTestId('phone-input'), '09121234567');
    await fireEvent.press(screen.getByTestId('phone-submit'));
    await waitFor(() => expect(api.requestOtp).toHaveBeenCalled());
    expect(server.url()).toBe('http://192.168.1.5:4000');
  });

  it('says what is wrong with an address', async () => {
    process.env.EXPO_PUBLIC_PREVIEW = '1';
    globalThis.fetch = jest.fn(async () => Promise.reject(new Error('x')));
    const server = setting();
    await renderApp(fakeApi({ refresh: async () => 'none' }), { deps: { server } });
    await fireEvent.changeText(await screen.findByTestId('server-input'), 'a b');
    await fireEvent.press(screen.getByTestId('server-save'));
    expect(await screen.findByText(/آدرس درست نیست/)).toBeTruthy();
    expect(server.set).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('server-input'), '192.168.1.5');
    await fireEvent.press(screen.getByTestId('server-save'));
    expect(await screen.findByText(/سروری جواب نداد/)).toBeTruthy();
  });
});

it('signed in: the address can change in the profile without signing out (that deletes rides)', async () => {
  process.env.EXPO_PUBLIC_PREVIEW = '1';
  globalThis.fetch = answer({ status: 'ok', providers: {} });
  const server = setting();
  const api = fakeApi({ refresh: async () => 'ok', me: jest.fn(async () => ONBOARDED) });
  await renderApp(api, { status: 'offline', me: ONBOARDED, url: '/profile', deps: { server } });
  await fireEvent.changeText(await screen.findByTestId('server-input'), '192.168.1.9');
  await fireEvent.press(screen.getByTestId('server-save'));
  await waitFor(() => expect(useSession.getState().status).toBe('online'));
  expect(server.url()).toBe('http://192.168.1.9:4000');
});

describe('demo data says so', () => {
  const trip = fakeTrip();
  const show = async () => {
    const deps = { server: setting() };
    const r = await renderApp(fakeApi({ me: async () => ONBOARDED, trip: async () => trip }), {
      status: 'online',
      me: ONBOARDED,
      url: `/trips/${TRIP_ID}`,
      deps,
    });
    await screen.findByTestId('trip-view');
    await act(async () => {});
    return r;
  };
  it('beside the line, the heights and the weather of a trip, in a preview build only', async () => {
    const r = await show();
    expect(screen.queryAllByText(MARK)).toHaveLength(0);
    await r.unmount();
    process.env.EXPO_PUBLIC_PREVIEW = '1';
    await show();
    expect(screen.getAllByText(MARK)).toHaveLength(3);
  });
});

describe('the build', () => {
  const base = appJson.expo as Parameters<typeof withPreview>[0];
  it('without the switch the configuration is untouched, so plain HTTP stays forbidden', () => {
    expect(withPreview(base, {})).toBe(base);
    expect(JSON.stringify(appJson)).not.toMatch(/cleartext/i);
  });
  it('with it: plain HTTP, the version of the tag, a number that grows', () => {
    const c = withPreview(base, { EXPO_PUBLIC_PREVIEW: '1', PREVIEW_VERSION: '0.1.0-preview.12' });
    expect(c.version).toBe('0.1.0.12');
    expect(c.android?.versionCode).toBe(10012);
    expect(c.android?.package).toBe(base.android?.package);
    expect(JSON.stringify(c.plugins)).toContain('with-cleartext');
    expect(() =>
      withPreview(base, { EXPO_PUBLIC_PREVIEW: '1', PREVIEW_VERSION: '1.0.0' }),
    ).toThrow();
  });
});
