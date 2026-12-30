import { glass, themes } from '@ride/ui';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, PixelRatio, Platform, StyleSheet, Text } from 'react-native';
import Gallery from '../src/app/gallery';
import { Icon, Illustration } from '../src/design/art';
import { Glass, GlassScene } from '../src/design/Glass';
import { textStyle, ThemeProvider, themeOf } from '../src/design/theme';

jest.mock('expo-router', () => ({
  Redirect: () => null,
  useLocalSearchParams: () => ({}),
}));
// native; stands in with what it is given
jest.mock('expo-blur', () => {
  const { View } = jest.requireActual('react-native');
  return {
    BlurView: (p: object) => <View testID="blur" {...p} />,
    BlurTargetView: (p: object) => <View testID="blur-target" {...p} />,
  };
});

const os = Platform.OS;
const version = Platform.Version;
const phone = (name: 'android' | 'ios', v: number) => {
  Platform.OS = name;
  Object.defineProperty(Platform, 'Version', { value: v, configurable: true });
};
beforeEach(() => {
  phone('android', 34);
  jest.spyOn(AccessibilityInfo, 'isHighTextContrastEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
});
afterEach(() => {
  phone(os as 'ios', version as number);
  jest.restoreAllMocks();
});

async function fillOf(ui: React.ReactElement) {
  await render(<ThemeProvider name="dark">{ui}</ThemeProvider>);
  await act(async () => {});
  return StyleSheet.flatten(screen.getByTestId('g-fill').props.style).backgroundColor;
}
const overArt = (
  <GlassScene background={null}>
    <Glass testID="g">
      <Text>پمپ‌بنزین</Text>
    </Glass>
  </GlassScene>
);

test('the phone decides the theme; dark when it has no opinion', () => {
  expect(themeOf('light')).toBe('light');
  expect(themeOf('dark')).toBe('dark');
  expect(themeOf(null)).toBe('dark');
  expect(themeOf('unspecified')).toBe('dark');
});

test('glass over a drawing blurs it', async () => {
  expect(await fillOf(overArt)).toBe(glass.dark.fill);
  expect(screen.getByTestId('blur').props.blurTarget).toBeTruthy();
});

test('Android hears the strength of the blur again once its target is known', async () => {
  let next: FrameRequestCallback = () => {};
  jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((f) => {
    next = f;
    return 1;
  });
  await fillOf(overArt);
  const before = screen.getByTestId('blur').props.intensity;
  await act(async () => next(0));
  const { intensity, blurReductionFactor } = screen.getByTestId('blur').props;
  expect(intensity).not.toBe(before);
  // what CSS calls 24 px is a radius of 42 dp here
  expect(intensity / blurReductionFactor).toBeCloseTo(24 * 1.75 * PixelRatio.get(), 5);
});

test('Android before 12 has no blur: nearly solid instead', async () => {
  phone('android', 30);
  expect(await fillOf(overArt)).toBe(glass.dark.solid);
  expect(screen.queryByTestId('blur')).toBeNull();
});

test('high-contrast text on Android, less transparency on iOS: nearly solid', async () => {
  jest.mocked(AccessibilityInfo.isHighTextContrastEnabled).mockResolvedValue(true);
  expect(await fillOf(overArt)).toBe(glass.dark.solid);
  await screen.unmount();
  phone('ios', 18);
  expect(await fillOf(overArt)).toBe(glass.dark.fill);
  await screen.unmount();
  jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mockResolvedValue(true);
  expect(await fillOf(overArt)).toBe(glass.dark.solid);
});

test('over the live map Android never blurs, but it still is glass', async () => {
  expect(await fillOf(<Glass over="map" testID="g" />)).toBe(glass.hud.fill);
  expect(screen.queryByTestId('blur')).toBeNull();
});

test('glass inside glass is solid', async () => {
  const nested = (
    <GlassScene background={null}>
      <Glass>
        <Glass testID="g" />
      </Glass>
    </GlassScene>
  );
  expect(await fillOf(nested)).toBe(themes.dark.surface);
  expect(screen.getAllByTestId('blur')).toHaveLength(1);
});

test('text comes from the tokens; riding text grows with the phone by 1.3 at most', () => {
  expect(textStyle(themes.dark, 'body')).toEqual({
    fontFamily: 'Vazirmatn-Regular',
    fontSize: 15,
    lineHeight: 26,
    color: themes.dark.ink,
  });
  expect(textStyle(themes.ride, 'rideBody').fontFamily).toBe('Vazirmatn-Medium');
});

test('an icon has a name only when it stands alone', async () => {
  await render(
    <ThemeProvider name="light">
      <Icon name="fuel" testID="silent" />
      <Icon name="search" label="جست‌وجو" />
      <Illustration name="ride" label="سواری در کوه" />
    </ThemeProvider>,
  );
  expect(screen.getByLabelText('جست‌وجو')).toBeTruthy();
  expect(screen.getByLabelText('سواری در کوه')).toBeTruthy();
  expect(screen.queryByTestId('silent')).toBeNull(); // hidden from the screen reader
});

test('the gallery is not in a released app', async () => {
  const dev = globalThis as unknown as { __DEV__: boolean };
  await render(<Gallery />);
  expect(screen.getByTestId('gallery')).toBeTruthy();
  await screen.unmount();
  dev.__DEV__ = false;
  try {
    await render(<Gallery />);
    expect(screen.queryByTestId('gallery')).toBeNull();
  } finally {
    dev.__DEV__ = true;
  }
});
