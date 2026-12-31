import { toPersianDigits } from '@ride/shared';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { radius, space, type } from '@ride/ui';
import { Vibration, View } from 'react-native';
import { themed, ThemeProvider, Txt } from '../design/theme';
import { BigButton, Screen } from '../ui';

export const COUNTDOWN_S = 30;

/** After a suspected crash. It only opens the SOS screen: the app never sends anything by itself. */
export function CrashScreen() {
  return (
    <ThemeProvider name="ride">
      <Countdown />
    </ThemeProvider>
  );
}

function Countdown() {
  const s = useStyles();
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
      <View style={s.panel}>
        <Txt tone="dangerInk" style={s.left} testID="crash-left">
          {toPersianDigits(left)}
        </Txt>
        <Txt tone="dangerInk">
          اگر جواب ندهی، صفحه‌ی کمک باز می‌شود. پیامک خودش فرستاده نمی‌شود.
        </Txt>
      </View>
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

const useStyles = themed((c) => ({
  panel: {
    gap: space[2],
    padding: space[3],
    borderRadius: radius.card,
    backgroundColor: c.danger,
  },
  left: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 2 * type.rideHuge[0],
    lineHeight: 2 * type.rideHuge[1],
    textAlign: 'center',
  },
}));
