import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeScreen } from '../src/HomeScreen';
import { ME } from '../test/helpers';

describe('HomeScreen', () => {
  const noop = jest.fn();

  it('shows app name, a Jalali date with Persian digits, and an honest empty garage', async () => {
    const go = jest.fn();
    await render(
      <HomeScreen
        me={ME}
        bikes={[]}
        offline={false}
        now={new Date('2026-12-20T10:00:00Z')}
        go={go}
        onSignOut={noop}
      />,
    );
    expect(screen.getByText('رکاب')).toBeTruthy();
    expect(screen.getByTestId('today')).toHaveTextContent('۲۹ آذر ۱۴۰۵');
    expect(screen.getByText('هنوز موتوری در گاراژ نیست.')).toBeTruthy();
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    await fireEvent.press(screen.getByTestId('open-spike'));
    expect(go).toHaveBeenCalledWith('/spike');
  });

  it('offline: shows the banner and hides actions that need the server', async () => {
    await render(<HomeScreen me={null} bikes={[]} offline go={noop} onSignOut={noop} />);
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    expect(screen.getByTestId('open-map')).toBeTruthy();
    expect(screen.queryByTestId('open-garage')).toBeNull();
    expect(screen.queryByTestId('sign-out')).toBeNull();
  });

  it('signing out asks once more when it would delete recorded rides', async () => {
    const onSignOut = jest.fn();
    await render(
      <HomeScreen me={ME} bikes={[]} offline={false} go={noop} onSignOut={onSignOut} hasRides />,
    );
    await fireEvent.press(screen.getByTestId('sign-out'));
    expect(onSignOut).not.toHaveBeenCalled();
    expect(screen.getByTestId('sign-out-warning')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sign-out'));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
