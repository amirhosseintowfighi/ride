import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeScreen } from '../src/HomeScreen';

describe('HomeScreen', () => {
  it('shows app name and a Jalali date with Persian digits', async () => {
    const onOpenSpike = jest.fn();
    await render(<HomeScreen now={new Date('2026-12-20T10:00:00Z')} onOpenSpike={onOpenSpike} />);
    expect(screen.getByText('رکاب')).toBeTruthy();
    expect(screen.getByTestId('today')).toHaveTextContent('۲۹ آذر ۱۴۰۵');
    await fireEvent.press(screen.getByTestId('open-spike'));
    expect(onOpenSpike).toHaveBeenCalledTimes(1);
  });
});
