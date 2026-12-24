import { formatJalaliDate, formatNumberFa, t, type Subscription } from '@ride/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { type } from '../theme';
import { BigButton, ErrorText, Screen } from '../ui';

export function PremiumScreen() {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const sub = useQuery({
    queryKey: ['subscription'],
    queryFn: () => api.subscription(),
    enabled: online,
  });
  return (
    <Screen title="اشتراک ویژه" testID="premium-screen">
      <Text style={type.body}>
        با اشتراک، خط مسیرهای «ویژه» باز می‌شود و می‌توانی آن‌ها را به برنامه‌ریز ببری. نقشه،
        مسیریابی، ثبت سفر، گزارش خطر و کمک همیشه رایگان است.
      </Text>
      {!online && <Text style={type.body}>این صفحه اینترنت می‌خواهد.</Text>}
      {online && sub.isPending && <Text style={type.body}>{t('common.loading')}</Text>}
      <ErrorText>{sub.isError ? errorFa(sub.error) : null}</ErrorText>
      {sub.data && <Offer sub={sub.data} />}
    </Screen>
  );
}

function Offer({ sub }: { sub: Subscription }) {
  const api = useApi();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** paying happens on the bank's page; the rider comes back and asks for the result */
  const [ref, setRef] = useState<string | null>(null);
  const shown = !sub.active && sub.offer !== null;
  useEffect(() => {
    if (shown) void api.premiumOfferSeen().catch(() => {}); // only a count
  }, [shown, api]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };
  const verify = async (r: string) => {
    qc.setQueryData(['subscription'], await api.verifyCheckout(r));
    await qc.invalidateQueries({ queryKey: ['routes'] });
  };
  const buy = async () => {
    const c = await api.checkout();
    if (sub.offer?.test) return verify(c.ref);
    setRef(c.ref);
    await Linking.openURL(c.redirectUrl);
  };

  if (sub.active)
    return (
      <Text style={type.title} testID="premium-until">
        اشتراکت تا {formatJalaliDate(new Date(sub.until!))} فعال است.
      </Text>
    );
  if (!sub.offer)
    return (
      <Text style={styles.note} testID="premium-none">
        فروش اشتراک هنوز شروع نشده است.
      </Text>
    );
  return (
    <>
      {sub.offer.amountRial > 0 && (
        <Text style={type.title}>
          یک ماه، {formatNumberFa(Math.round(sub.offer.amountRial / 10))} تومان
        </Text>
      )}
      {sub.offer.test && (
        <Text style={styles.note} testID="premium-test">
          پرداخت آزمایشی است: پولی کم نمی‌شود.
        </Text>
      )}
      <ErrorText>{error}</ErrorText>
      <BigButton
        label={sub.offer.test ? 'فعال کردن یک ماه آزمایشی' : 'پرداخت'}
        disabled={busy}
        onPress={() => void act(buy)}
        testID="premium-buy"
      />
      {ref && (
        <BigButton
          label="پرداخت کردم"
          variant="secondary"
          disabled={busy}
          onPress={() => void act(() => verify(ref))}
          testID="premium-verify"
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  note: { ...type.body, padding: 12, borderRadius: 12, backgroundColor: '#FEF3C7' },
});
