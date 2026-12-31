import { normalizeIranMobile } from '@ride/shared';
import { useState } from 'react';

import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useRouter } from 'expo-router';
import { AuthHero } from '../design/AuthHero';
import { ServerField } from '../preview/ServerField';
import { BigButton, ErrorText, Field, Screen, Txt } from '../ui';

export function PhoneScreen() {
  const api = useApi();
  const router = useRouter();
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
      router.push({
        pathname: '/verify',
        params: { phone: e164, resendAfterS: String(r.resendAfterS) },
      });
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <AuthHero title="ورود">
        <Txt>با شماره موبایلت وارد شو. کد تأیید پیامک می‌شود.</Txt>
        <Field
          label="شماره موبایل"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          placeholder="۰۹۱۲ ۱۲۳ ۴۵۶۷"
          testID="phone-input"
        />
      </AuthHero>
      <ServerField live />
      <ErrorText>{error}</ErrorText>
      <BigButton
        label={busy ? 'در حال ارسال…' : 'دریافت کد'}
        onPress={busy ? () => {} : submit}
        testID="phone-submit"
      />
      <BigButton
        label="آزمون‌های دستگاه"
        variant="secondary"
        onPress={() => router.push('/spike')}
        icon="wrench"
        testID="open-spike"
      />
    </Screen>
  );
}
