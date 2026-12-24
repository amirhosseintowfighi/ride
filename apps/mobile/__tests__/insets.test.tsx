/** Android draws the app under its navigation bar: nothing tappable may end up there. */
import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

it.each(['/', '/map', '/profile'])('%s ends above the navigation bar', async (url) => {
  await renderApp(fakeApi(), { status: 'online', me: ONBOARDED, url });
  const root = await screen.findByTestId('app-root');
  expect(StyleSheet.flatten(root.props.style)).toMatchObject({ flex: 1, paddingBottom: 48 });
});

it('scrolled text does not run through the clock and the battery', async () => {
  await renderApp(fakeApi(), { status: 'online', me: ONBOARDED, url: '/profile' });
  const strip = await screen.findByTestId('status-bar-strip');
  expect(StyleSheet.flatten(strip.props.style)).toMatchObject({ top: 0, height: 24 });
  expect(strip.props.pointerEvents).toBe('none');
});
