import { Illustration } from '../design/art';
import { BigButton, Screen, Txt } from '../ui';

export const SOS_LIMITS_FA =
  'رکاب خودش با کسی تماس نمی‌گیرد. پیامک را خودت می‌فرستی و بدون آنتن فرستاده نمی‌شود.';

/** Once, before the first use (PLAN M5). */
export function SafetyNoticeScreen({ onAccept }: { onAccept: () => void }) {
  return (
    <Screen
      title="پیش از حرکت"
      hero={<Illustration name="ride" style={{ height: 180, alignSelf: 'center' }} />}
      testID="safety-notice"
    >
      <Txt>
        مسیر، هوا، بنزین و زمان رسیدن تخمینی است. جاده ممکن است بسته یا خراب باشد. تابلوها و چشم
        خودت مهم‌تر از این برنامه‌اند.
      </Txt>
      <Txt>در حال حرکت با گوشی کار نکن. اول جای امن بایست.</Txt>
      <Txt>{SOS_LIMITS_FA} در سفر تنها، مسیر و ساعت برگشتت را از قبل به کسی بگو.</Txt>
      <BigButton label="فهمیدم" onPress={onAccept} testID="accept-notice" />
    </Screen>
  );
}
