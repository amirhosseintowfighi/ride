import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { useStore } from 'zustand';
import { ApiError } from '../api/client';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { forgetRider } from '../session/forget';
import { useSession } from '../session/session';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Screen } from '../ui';

/** For good: on the server and on this phone (D-057). */
export function DeleteAccountScreen() {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const recording = useStore(getAppDeps().recorder, (s) => s.active !== null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount();
    } catch (e) {
      // no answer: it may have worked all the same, and then the session is gone too
      const lost = e instanceof ApiError && e.code === 'network';
      if (!lost || (await api.client.refresh()) !== 'rejected') {
        setError(
          lost
            ? 'جوابی نیامد و معلوم نیست حساب پاک شد یا نه. وقتی وصل شدی و هنوز در حسابت بودی، دوباره امتحان کن.'
            : errorFa(e),
        );
        setAsking(false);
        setBusy(false);
        return;
      }
    }
    await forgetRider(getAppDeps());
    Alert.alert('حسابت پاک شد', 'از این گوشی و از سرور ما.', [{ text: 'باشه' }]);
  };

  const buttons = () => {
    if (recording)
      return (
        <Text style={type.title} testID="delete-needs-finish">
          یک سفر در حال ثبت است. اول تمامش کن.
        </Text>
      );
    if (busy) return <Text style={type.title}>در حال پاک کردن…</Text>;
    if (!online)
      return (
        <Text style={type.title} testID="delete-needs-connection">
          برای حذف حساب باید به اینترنت وصل باشی.
        </Text>
      );
    if (!asking)
      return (
        <BigButton
          variant="danger"
          label="حذف حساب"
          onPress={() => setAsking(true)}
          testID="delete-account"
        />
      );
    // the way back takes the place of the first button: a double tap deletes nothing
    return (
      <>
        <BigButton label="نه، نگهش دار" onPress={() => setAsking(false)} testID="keep-account" />
        <Text style={type.title}>مطمئنی؟ این کار برگشت ندارد.</Text>
        <BigButton
          variant="danger"
          label="بله، برای همیشه پاک کن"
          onPress={() => void remove()}
          testID="delete-account-now"
        />
      </>
    );
  };

  return (
    <Screen title="حذف حساب" testID="delete-account-screen">
      <Text style={type.body}>
        از سرور ما پاک می‌شود: شماره، نام، وزن و همراه‌های اضطراری، موتورها و سوخت‌گیری‌ها، سفرهای
        ذخیره‌شده و پیوندهایشان، نظرها، عکس‌ها و خطرهایی که گزارش کرده‌ای.
      </Text>
      <Text style={type.body}>
        از این گوشی هم پاک می‌شود، همراه با سفرهای ثبت‌شده. اگر سفری را می‌خواهی، اول فایل GPX آن را
        برای خودت بفرست. نقشه‌های دانلودشده می‌مانند.
      </Text>
      <Text style={[type.body, { color: colors.muted }]}>
        بعداً می‌توانی با همین شماره دوباره حساب بسازی، ولی خالی.
      </Text>
      <ErrorText testID="delete-error">{error}</ErrorText>
      {buttons()}
    </Screen>
  );
}
