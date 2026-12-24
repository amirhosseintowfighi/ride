import { useState } from 'react';
import { Linking, Platform, Text } from 'react-native';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Screen } from '../ui';

/** From general knowledge of these phones; menu names differ by version and are not checked here. */
const MAKERS = [
  {
    match: /xiaomi|redmi|poco/i,
    name: 'شیائومی، ردمی، پوکو',
    steps: [
      'در اطلاعات برنامه، «شروع خودکار» (Autostart) را روشن کن.',
      'در همان صفحه، «صرفه‌جویی باتری» را روی «بدون محدودیت» (No restrictions) بگذار.',
    ],
  },
  {
    match: /samsung/i,
    name: 'سامسونگ',
    steps: [
      'در اطلاعات برنامه، باتری را روی «نامحدود» (Unrestricted) بگذار.',
      'در تنظیمات باتری، رکاب را به «برنامه‌هایی که هرگز نمی‌خوابند» (Never sleeping apps) اضافه کن.',
    ],
  },
  {
    match: /huawei|honor/i,
    name: 'هواوی و آنر',
    steps: [
      'در تنظیمات باتری، «راه‌اندازی برنامه» (App launch) را باز کن.',
      'رکاب را روی مدیریت دستی بگذار و هر سه گزینه را روشن کن.',
    ],
  },
  {
    match: /./,
    name: 'گوشی‌های دیگر',
    steps: ['در اطلاعات برنامه، باتری را روی «نامحدود» (Unrestricted) بگذار.'],
  },
];

const maker = () => (Platform.OS === 'android' ? Platform.constants.Manufacturer : '');

/** Why recordings stop with the screen off, and what helps. */
export function BatteryScreen() {
  const [error, setError] = useState<string | null>(null);
  const mine = MAKERS.find((m) => m.match.test(maker() || '?'))!;
  const open = (run: () => Promise<unknown>) => {
    setError(null);
    run().catch(() => setError('باز نشد. خودت از تنظیمات گوشی برو.'));
  };
  return (
    <Screen title="اگر ثبت سفر قطع می‌شود" testID="battery-screen">
      <Text style={type.body}>
        بعضی گوشی‌ها برای صرفه‌جویی، برنامه‌ها را با صفحه‌ی خاموش می‌بندند. آن وقت وسط سفر جای خالی
        می‌افتد.
      </Text>
      {[mine, ...MAKERS.filter((m) => m !== mine)].map((m, i) => (
        <Text
          key={m.name}
          style={[type.body, i > 0 && { color: colors.muted }]}
          testID={i === 0 ? 'battery-mine' : undefined}
        >
          {m.name}: {m.steps.join(' ')}
        </Text>
      ))}
      <Text style={type.body}>اسم گزینه‌ها در هر گوشی و هر نسخه کمی فرق می‌کند.</Text>
      <BigButton
        label="باز کردن اطلاعات برنامه"
        onPress={() => open(() => Linking.openSettings())}
        testID="battery-app-settings"
      />
      {Platform.OS === 'android' && (
        <BigButton
          variant="secondary"
          label="تنظیمات بهینه‌سازی باتری"
          onPress={() =>
            open(() => Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS'))
          }
          testID="battery-optimisation"
        />
      )}
      <ErrorText>{error}</ErrorText>
      <Text style={type.body}>
        بعد یک سفر کوتاه با صفحه‌ی خاموش ثبت کن و ببین خط مسیر کامل است یا نه.
      </Text>
    </Screen>
  );
}
