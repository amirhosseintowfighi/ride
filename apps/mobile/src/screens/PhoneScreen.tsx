import { normalizeIranMobile } from '@ride/shared';
import { useState } from 'react';
import { Text } from 'react-native';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useNav } from '../nav/store';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Field, Screen } from '../ui';

export function PhoneScreen() {
  const api = useApi();
  const push = useNav((s) => s.push);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e164 = normalizeIranMobile(phone);
    if (!e164) return setError('شماره موبایل معتبر نیست.');
    setError(null);
    setBusy(true);
    try {
      const r = await api.requestOtp(e164);
      push({ name: 'code', phoneE164: e164, resendAfterS: r.resendAfterS });
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="ورود">
      <Text style={[type.body, { color: colors.muted }]}>
        با شماره موبایلت وارد شو. کد تأیید پیامک می‌شود.
      </Text>
      <Field
        label="شماره موبایل"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="۰۹۱۲ ۱۲۳ ۴۵۶۷"
        testID="phone-input"
      />
      <ErrorText>{error}</ErrorText>
      <BigButton
        label={busy ? 'در حال ارسال…' : 'دریافت کد'}
        onPress={busy ? () => {} : submit}
        testID="phone-submit"
      />
    </Screen>
  );
}
