import { otpCodeSchema, toPersianDigits } from '@ride/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Field, Screen } from '../ui';

export function CodeScreen({
  phoneE164,
  resendAfterS,
}: {
  phoneE164: string;
  resendAfterS: number;
}) {
  const api = useApi();
  const qc = useQueryClient();
  const setStatus = useSession((s) => s.set);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(resendAfterS);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async () => {
    const parsed = otpCodeSchema.safeParse(code);
    if (!parsed.success) return setError('کد ۶ رقمی را وارد کن.');
    setBusy(true);
    setError(null);
    try {
      const me = await api.verifyOtp(phoneE164, parsed.data);
      qc.setQueryData(['me'], me);
      // the root layout's guard swaps to the signed-in stack; home redirects to onboarding if needed
      setStatus('online');
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      const r = await api.requestOtp(phoneE164);
      setWait(r.resendAfterS);
      setError(null);
    } catch (e) {
      setError(errorFa(e));
    }
  };

  const local = toPersianDigits(`0${phoneE164.slice(3)}`);
  return (
    <Screen title="کد تأیید">
      <Text style={[type.body, { color: colors.muted }]}>کد پیامک‌شده به {local} را وارد کن.</Text>
      <Field
        label="کد ۶ رقمی"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        testID="code-input"
      />
      <ErrorText>{error}</ErrorText>
      <BigButton
        label={busy ? 'در حال بررسی…' : 'ورود'}
        onPress={busy ? () => {} : verify}
        testID="code-submit"
      />
      <BigButton
        variant="secondary"
        label={wait > 0 ? `ارسال دوباره (${toPersianDigits(wait)})` : 'ارسال دوباره'}
        onPress={wait > 0 ? () => {} : resend}
        testID="code-resend"
      />
    </Screen>
  );
}
