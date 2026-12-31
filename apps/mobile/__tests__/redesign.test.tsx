/** The rules of docs/design/DESIGN.md that hold for every screen of the app. */
import { themes, type ThemeName } from '@ride/ui';
import { screen, within } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as RN from 'react-native';
import { setNavBar } from '../modules/nav-bar';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

jest.mock('../modules/nav-bar', () => ({ setNavBar: jest.fn() }));

const phoneIs = (scheme: 'light' | 'dark') =>
  jest.spyOn(RN, 'useColorScheme').mockReturnValue(scheme);
afterEach(() => jest.restoreAllMocks());

const background = (id: string) =>
  RN.StyleSheet.flatten(screen.getByTestId(id).props.style).backgroundColor;
const open = (url: string) => renderApp(fakeApi(), { status: 'online', me: ONBOARDED, url });

it.each(['light', 'dark'] as const)('the app follows the phone: %s', async (scheme) => {
  phoneIs(scheme);
  await open('/profile');
  await screen.findByTestId('profile-save');
  for (const id of ['profile-screen', 'app-root', 'status-bar-strip'])
    expect([id, background(id)]).toEqual([id, themes[scheme].bg]);
  expect(background('profile-save')).toBe(themes[scheme].accent);
  expect(setNavBar).toHaveBeenLastCalledWith(scheme === 'dark');
});

it.each([
  ['/sos', 'sos-screen'],
  ['/crash', 'crash-screen'],
  ['/hazard', 'hazard-denied'], // no location in a test: the same screen, asking for it
])('%s is dark by day too, up to the clock', async (url, id) => {
  phoneIs('light');
  await open(url);
  await screen.findByTestId(id);
  for (const at of [id, 'app-root', 'status-bar-strip'])
    expect([at, background(at)]).toEqual([at, themes.ride.bg]);
  expect(setNavBar).toHaveBeenLastCalledWith(true); // Android's buttons
});

it('nothing to press is smaller than 64 dp', async () => {
  for (const url of ['/', '/plan', '/profile', '/ride', '/sos', '/hazard', '/packs', '/rides']) {
    await open(url);
    await screen.findByTestId('app-root');
    const small = within(screen.getByTestId('app-root'))
      .queryAllByRole(/^(button|switch|radio|link)$/ as never)
      .filter((b) => b.type !== 'RCTSwitch')
      .map((b) => ({ id: b.props.testID, ...RN.StyleSheet.flatten(b.props.style) }))
      .filter((s) => Number(s.minHeight ?? s.height ?? 0) < 64)
      .map((s) => `${url} ${s.id}`);
    expect(small).toEqual([]);
    await screen.unmount();
  }
});

const src = join(__dirname, '../src');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => [f, readFileSync(join(src, f), 'utf8')] as const);

it('colours come from the tokens only', () => {
  const own = files.flatMap(([f, code]) =>
    (code.match(/#[0-9A-Fa-f]{6,8}\b|rgba?\(/g) ?? []).map((c) => `${f}: ${c}`),
  );
  expect(own).toEqual([]);
});

it('no character stands in for an icon', () => {
  const found = files
    .filter(([f]) => !f.startsWith('spike'))
    .flatMap(([f, code]) =>
      (code.match(/>\s*[×+−★✓✗→←]\s*</g) ?? []).map((c) => `${f}: ${c.trim()}`),
    );
  expect(found).toEqual([]);
});

it('one kind of paid mark: ink on solid, never the accent', async () => {
  const names: ThemeName[] = ['dark', 'light'];
  const { PaidBadge } = jest.requireActual('../src/ads/PaidBadge');
  const { ThemeProvider } = jest.requireActual('../src/design/theme');
  const { render } = jest.requireActual('@testing-library/react-native');
  for (const name of names) {
    await render(
      <ThemeProvider name={name}>
        <PaidBadge>سپانسری</PaidBadge>
      </ThemeProvider>,
    );
    const s = RN.StyleSheet.flatten(screen.getByText('سپانسری').props.style);
    expect(s).toMatchObject({
      color: themes[name].ink,
      borderColor: themes[name].ink,
      backgroundColor: themes[name].surface,
    });
    await screen.unmount();
  }
});
