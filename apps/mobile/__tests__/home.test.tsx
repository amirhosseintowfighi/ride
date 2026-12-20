import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeScreen } from '../src/HomeScreen';
import { ME } from '../test/helpers';

describe('HomeScreen', () => {
  it('shows app name, a Jalali date with Persian digits, and an honest empty garage', async () => {
    const onOpenSpike = jest.fn();
    const noop = jest.fn();
    await render(
      <HomeScreen
        me={ME}
        bikes={[]}
        now={new Date('2026-12-20T10:00:00Z')}
        onOpenSpike={onOpenSpike}
        onGarage={noop}
        onProfile={noop}
        onSignOut={noop}
      />,
    );
    expect(screen.getByText('رکاب')).toBeTruthy();
    expect(screen.getByTestId('today')).toHaveTextContent('۲۹ آذر ۱۴۰۵');
    expect(screen.getByText('هنوز موتوری در گاراژ نیست.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('open-spike'));
    expect(onOpenSpike).toHaveBeenCalledTimes(1);
  });
});
