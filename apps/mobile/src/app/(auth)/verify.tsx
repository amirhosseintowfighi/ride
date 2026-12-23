import { Redirect, useLocalSearchParams } from 'expo-router';
import { CodeScreen } from '../../screens/CodeScreen';

export default function Verify() {
  const { phone, resendAfterS } = useLocalSearchParams<{ phone?: string; resendAfterS?: string }>();
  // reached without a phone (e.g. a stale deep link): start over
  if (!phone) return <Redirect href="/sign-in" />;
  return <CodeScreen phoneE164={phone} resendAfterS={Number(resendAfterS ?? 0) || 0} />;
}
