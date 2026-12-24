import { Text } from 'react-native';
import { type } from '../theme';
import { BigButton, Screen } from '../ui';

export const SOS_LIMITS_FA =
  'رکاب خودش با کسی تماس نمی‌گیرد. پیامک را خودت می‌فرستی و بدون آنتن فرستاده نمی‌شود.';

/** Once, before the first use (PLAN M5). */
export function SafetyNoticeScreen({ onAccept }: { onAccept: () => void }) {
  return (
    <Screen title="پیش از حرکت" testID="safety-notice">
      <Text style={type.body}>
        مسیر، هوا، بنزین و زمان رسیدن تخمینی است. جاده ممکن است بسته یا خراب باشد. تابلوها و چشم
        خودت مهم‌تر از این برنامه‌اند.
      </Text>
      <Text style={type.body}>در حال حرکت با گوشی کار نکن. اول جای امن بایست.</Text>
      <Text style={type.body}>
        {SOS_LIMITS_FA} در سفر تنها، مسیر و ساعت برگشتت را از قبل به کسی بگو.
      </Text>
      <BigButton label="فهمیدم" onPress={onAccept} testID="accept-notice" />
    </Screen>
  );
}
