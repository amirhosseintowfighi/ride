import { formatJalaliDate } from '@ride/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps } from '../AppContext';
import { kmExactFa } from '../rides/format';
import { Track } from '../rides/Track';
import { flushTotals } from '../rides/totals';
import { durationFa } from '../trips/format';
import { BigButton, Card, EmptyState, LinkCard, Screen, Txt } from '../ui';

export function RidesScreen() {
  const router = useRouter();
  const [rides, setRides] = useState(() => getAppDeps().rides.list());
  useFocusEffect(useCallback(() => setRides(getAppDeps().rides.list()), []));
  return (
    <Screen title="سفرهای ثبت‌شده" testID="rides-screen">
      {rides.map((r) => (
        <LinkCard
          key={r.id}
          testID={`ride-${r.id}`}
          onPress={() => router.push({ pathname: '/rides/[id]', params: { id: r.id } })}
        >
          <Track lines={r.lines} height={72} />
          <Txt as="h2">{kmExactFa(r.distanceM)}</Txt>
          <Txt tone="muted">
            {formatJalaliDate(new Date(r.startedAt))} · {durationFa(r.movingS)} در حرکت
          </Txt>
        </LinkCard>
      ))}
      {rides.length ? (
        <Txt tone="muted">
          نقشه و جزئیات این سفرها فقط روی همین گوشی است. برای نگه‌داشتن، فایل GPX را جای دیگری ذخیره
          کن.
        </Txt>
      ) : (
        <EmptyState art="noRides">
          <Txt>هنوز سفری ثبت نکرده‌ای.</Txt>
        </EmptyState>
      )}
      {rides.length > 0 && <Totals />}
      <BigButton label="ثبت سفر" onPress={() => router.push('/ride')} testID="new-ride" />
      <AdSlot slot="journal" />
    </Screen>
  );
}

/** Off until the rider says yes; the answer can be changed here. */
function Totals() {
  const { totals, rides, api } = getAppDeps();
  const [share, setShare] = useState(() => totals.load().share);
  const choose = (yes: boolean) => {
    const s = totals.load();
    // taking a yes back deletes what was sent
    totals.save({ ...s, share: yes, forget: s.forget || (!yes && s.share === true) });
    setShare(yes);
    void flushTotals(totals, rides.list(), api);
  };
  if (share === null)
    return (
      <Card testID="totals-question">
        <Txt>
          آمار سفرهایت را برای بهتر شدن رکاب می‌فرستی؟ فقط روز، مسافت و مدت حرکت فرستاده می‌شود، نه
          جای تو و نه خط سفر.
        </Txt>
        <BigButton label="می‌فرستم" onPress={() => choose(true)} testID="totals-yes" />
        <BigButton
          label="نه، نفرست"
          variant="secondary"
          onPress={() => choose(false)}
          testID="totals-no"
        />
      </Card>
    );
  return (
    <>
      <Txt tone="muted">
        {share
          ? 'روز، مسافت و مدت حرکت سفرهایت فرستاده می‌شود.'
          : 'چیزی از سفرهایت فرستاده نمی‌شود.'}
      </Txt>
      <BigButton
        label={share ? 'دیگر نفرست و قبلی‌ها را پاک کن' : 'فرستادن آمار سفرها'}
        variant="secondary"
        onPress={() => choose(!share)}
        testID={share ? 'totals-off' : 'totals-on'}
      />
    </>
  );
}
