import { useState } from 'react';
import { Alert } from 'react-native';
import { useStore } from 'zustand';
import { ApiError } from '../api/client';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { forgetRider } from '../session/forget';
import { useSession } from '../session/session';
import { BigButton, ErrorText, Screen, Txt } from '../ui';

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
        <Txt as="h2" testID="delete-needs-finish">
          یک سفر در حال ثبت است. اول تمامش کن.
        </Txt>
      );
    if (busy) return <Txt as="h2">در حال پاک کردن…</Txt>;
    if (!online)
      return (
        <Txt as="h2" testID="delete-needs-connection">
          برای حذف حساب باید به اینترنت وصل باشی.
        </Txt>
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
        <Txt as="h2">مطمئنی؟ این کار برگشت ندارد.</Txt>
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
      <Txt>
        از سرور ما پاک می‌شود: شماره، نام، وزن و همراه‌های اضطراری، موتورها و سوخت‌گیری‌ها، سفرهای
        ذخیره‌شده و پیوندهایشان، نظرها، عکس‌ها و خطرهایی که گزارش کرده‌ای.
      </Txt>
      <Txt>
        از این گوشی هم پاک می‌شود، همراه با سفرهای ثبت‌شده. اگر سفری را می‌خواهی، اول فایل GPX آن را
        برای خودت بفرست. نقشه‌های دانلودشده می‌مانند.
      </Txt>
      <Txt tone="muted">بعداً می‌توانی با همین شماره دوباره حساب بسازی، ولی خالی.</Txt>
      <ErrorText testID="delete-error">{error}</ErrorText>
      {buttons()}
    </Screen>
  );
}
