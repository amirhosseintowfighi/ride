import { toPersianDigits } from '@ride/shared';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, Vibration } from 'react-native';
import { colors, type } from '../theme';
import { BigButton, Screen } from '../ui';

export const COUNTDOWN_S = 30;

/** After a suspected crash. It only opens the SOS screen: the app never sends anything by itself. */
export function CrashScreen() {
  useKeepAwake();
  const router = useRouter();
  const [end] = useState(() => Date.now() + COUNTDOWN_S * 1000);
  const [left, setLeft] = useState(COUNTDOWN_S);

  useEffect(() => {
    Vibration.vibrate([0, 700, 300], true);
    const timer = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(timer);
        router.replace('/sos');
      }
    }, 250);
    return () => {
      clearInterval(timer);
      Vibration.cancel();
    };
  }, [end, router]);

  return (
    <Screen title="تصادف کردی؟" testID="crash-screen">
      <Text style={styles.left} testID="crash-left">
        {toPersianDigits(left)}
      </Text>
      <Text style={type.body}>
        اگر جواب ندهی، صفحه‌ی کمک باز می‌شود. پیامک خودش فرستاده نمی‌شود.
      </Text>
      <BigButton
        label="خوبم"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        testID="crash-cancel"
      />
      <BigButton
        variant="danger"
        label="کمک می‌خواهم"
        onPress={() => router.replace('/sos')}
        testID="crash-help"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  left: { ...type.huge, fontSize: 120, textAlign: 'center', color: colors.danger },
});
