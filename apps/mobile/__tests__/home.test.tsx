import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeScreen } from '../src/HomeScreen';
import { ME } from '../test/helpers';

describe('HomeScreen', () => {
  const noop = jest.fn();

  it('shows app name, a Jalali date with Persian digits, and an honest empty garage', async () => {
    const onOpenSpike = jest.fn();
    await render(
      <HomeScreen
        me={ME}
        bikes={[]}
        offline={false}
        now={new Date('2026-12-20T10:00:00Z')}
        onOpenSpike={onOpenSpike}
        onPlan={noop}
        onTrips={noop}
        onMap={noop}
        onPacks={noop}
        onGarage={noop}
        onProfile={noop}
        onSignOut={noop}
      />,
    );
    expect(screen.getByText('رکاب')).toBeTruthy();
    expect(screen.getByTestId('today')).toHaveTextContent('۲۹ آذر ۱۴۰۵');
    expect(screen.getByText('هنوز موتوری در گاراژ نیست.')).toBeTruthy();
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    await fireEvent.press(screen.getByTestId('open-spike'));
    expect(onOpenSpike).toHaveBeenCalledTimes(1);
  });

  it('offline: shows the banner and hides actions that need the server', async () => {
    await render(
      <HomeScreen
        me={null}
        bikes={[]}
        offline
        onOpenSpike={noop}
        onPlan={noop}
        onTrips={noop}
        onMap={noop}
        onPacks={noop}
        onGarage={noop}
        onProfile={noop}
        onSignOut={noop}
      />,
    );
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    expect(screen.getByTestId('open-map')).toBeTruthy();
    expect(screen.queryByTestId('open-garage')).toBeNull();
    expect(screen.queryByTestId('sign-out')).toBeNull();
  });
});
