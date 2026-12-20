import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BikeFormScreen } from '../src/screens/BikeFormScreen';
import { CodeScreen } from '../src/screens/CodeScreen';
import { PhoneScreen } from '../src/screens/PhoneScreen';
import { ProfileScreen } from '../src/screens/ProfileScreen';
import { fakeApi, ME, MODEL, renderWith, top } from '../test/helpers';

describe('PhoneScreen', () => {
  it('normalises Persian digits to E.164 and moves to the code screen', async () => {
    const api = fakeApi();
    await renderWith(<PhoneScreen />, api);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '۰۹۱۲ ۱۲۳ ۴۵۶۷');
    await fireEvent.press(screen.getByTestId('phone-submit'));
    await waitFor(() =>
      expect(top()).toEqual({ name: 'code', phoneE164: '+989121234567', resendAfterS: 60 }),
    );
    expect(api.requestOtp).toHaveBeenCalledWith('+989121234567');
  });

  it('rejects an invalid number without calling the API', async () => {
    const api = fakeApi();
    await renderWith(<PhoneScreen />, api);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '۱۲۳');
    await fireEvent.press(screen.getByTestId('phone-submit'));
    expect(await screen.findByText('شماره موبایل معتبر نیست.')).toBeTruthy();
    expect(api.requestOtp).not.toHaveBeenCalled();
  });
});

describe('CodeScreen', () => {
  it('verifies a Persian-digit code and starts onboarding for a new rider', async () => {
    const api = fakeApi();
    await renderWith(<CodeScreen phoneE164="+989121234567" resendAfterS={60} />, api);
    await fireEvent.changeText(screen.getByTestId('code-input'), '۱۲۳۴۵۶');
    await fireEvent.press(screen.getByTestId('code-submit'));
    await waitFor(() => expect(top()).toEqual({ name: 'profile', onboarding: true }));
    expect(api.verifyOtp).toHaveBeenCalledWith('+989121234567', '123456');
  });

  it('goes straight home for a rider with a complete profile', async () => {
    const api = fakeApi({
      verifyOtp: jest.fn(async () => ({
        ...ME,
        weightKg: 80,
        emergencyContacts: [{ name: 'م', phoneE164: '+989351112233' }],
      })),
    });
    await renderWith(<CodeScreen phoneE164="+989121234567" resendAfterS={0} />, api);
    await fireEvent.changeText(screen.getByTestId('code-input'), '123456');
    await fireEvent.press(screen.getByTestId('code-submit'));
    await waitFor(() => expect(top()).toEqual({ name: 'home' }));
  });
});

describe('ProfileScreen', () => {
  it('requires weight and a contact, then saves a normalised payload', async () => {
    const api = fakeApi();
    await renderWith(<ProfileScreen onboarding />, api);
    await fireEvent.press(await screen.findByTestId('profile-save'));
    expect(await screen.findByText('وزن را بین ۳۰ تا ۲۵۰ کیلوگرم وارد کن.')).toBeTruthy();
    expect(screen.getByText('حداقل یک همراه اضطراری لازم است.')).toBeTruthy();
    expect(api.updateMe).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('weight-input'), '۸۲');
    await fireEvent.changeText(screen.getByTestId('contact-name-0'), ' مریم ');
    await fireEvent.changeText(screen.getByTestId('contact-phone-0'), '۰۹۳۵ ۱۱۱ ۲۲۳۳');
    await fireEvent.press(screen.getByTestId('profile-save'));
    await waitFor(() => expect(top()).toEqual({ name: 'garage', onboarding: true }));
    expect(api.updateMe).toHaveBeenCalledWith({
      displayName: null,
      weightKg: 82,
      emergencyContacts: [{ name: 'مریم', phoneE164: '+989351112233' }],
    });
  });

  it('shows the phone error under the right contact row', async () => {
    const api = fakeApi();
    await renderWith(<ProfileScreen onboarding={false} />, api);
    await fireEvent.changeText(await screen.findByTestId('weight-input'), '80');
    await fireEvent.press(screen.getByTestId('add-contact'));
    await fireEvent.changeText(screen.getByTestId('contact-name-1'), 'علی');
    await fireEvent.changeText(screen.getByTestId('contact-phone-1'), '0912');
    await fireEvent.press(screen.getByTestId('profile-save'));
    expect(await screen.findByText('شماره موبایل معتبر نیست.')).toBeTruthy();
    expect(api.updateMe).not.toHaveBeenCalled();
  });
});

describe('BikeFormScreen', () => {
  it('adds a bike with luggage and a custom tank', async () => {
    const api = fakeApi();
    await renderWith(<BikeFormScreen />, api, [
      { name: 'garage', onboarding: true },
      { name: 'bikeForm' },
    ]);
    await fireEvent.press(await screen.findByLabelText('Honda CRF300L'));
    await fireEvent.press(screen.getByLabelText('وزن بار بیشتر'));
    await fireEvent.press(screen.getByLabelText('وزن بار بیشتر'));
    expect(screen.getByTestId('وزن بار-value')).toHaveTextContent('۱۰ کیلوگرم');
    await fireEvent(screen.getByTestId('custom-tank'), 'valueChange', true);
    expect(screen.getByTestId('حجم باک-value')).toHaveTextContent('۷٫۸ لیتر');
    await fireEvent.press(screen.getByLabelText('حجم باک بیشتر'));
    await fireEvent.press(screen.getByTestId('bike-save'));
    await waitFor(() => expect(top()).toEqual({ name: 'garage', onboarding: true }));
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
    await renderWith(<BikeFormScreen />, api);
    await fireEvent.press(await screen.findByTestId('bike-save'));
    expect(await screen.findByText('مدل موتور را انتخاب کن.')).toBeTruthy();
    expect(api.addBike).not.toHaveBeenCalled();
  });
});
