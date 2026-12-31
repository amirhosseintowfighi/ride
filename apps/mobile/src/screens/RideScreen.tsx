import { formatDecimalFa, formatNumberFa } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { useStore } from 'zustand';
import { bikeName } from '../HomeScreen';
import { getAppDeps, useApi } from '../AppContext';
import { calibrationFa, clockFa, kmExactFa, kphFa } from '../rides/format';
import { useSession } from '../session/session';
import { ThemeProvider, Txt } from '../design/theme';
import { BigButton, Card, Choice, ErrorText, Note, Row, Screen, ToggleRow } from '../ui';
import { Fact } from '../ui/Fact';

/** Without it the recording works too, only its notification stays hidden. */
async function askForNotifications() {
  if (Platform.OS === 'android' && Platform.Version >= 33)
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => {});
}

export function RideScreen() {
  const active = useStore(getAppDeps().recorder, (s) => s.active);
  return active ? (
    <ThemeProvider name="ride">
      <Recording />
    </ThemeProvider>
  ) : (
    <Start />
  );
}

function Start() {
  const api = useApi();
  const router = useRouter();
  const { recorder, positions, crashSetting } = getAppDeps();
  const [crash, setCrash] = useState(() => crashSetting.enabled());
  const online = useSession((s) => s.status) === 'online';
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes(), enabled: online });
  const [picked, setPicked] = useState<string | null>(null);
  const bike = bikes.data?.find((b) => b.id === picked) ?? bikes.data?.[0];
  const { autoSavedId, endedEmpty } = useStore(recorder);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!(await positions.allow())) {
        setError('بدون اجازه‌ی موقعیت دقیق نمی‌شود سفر را ثبت کرد.');
        return;
      }
      await askForNotifications();
      await recorder.getState().start(bike?.id ?? null);
    } catch {
      setError('ثبت شروع نشد. اجازه‌ی موقعیت «دقیق» و روشن بودن GPS را ببین.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="ثبت سفر" testID="ride-start-screen">
      {endedEmpty && (
        <Note kind="info" testID="ride-empty">
          حرکتی ثبت نشد، پس چیزی ذخیره نکردم.
        </Note>
      )}
      {autoSavedId && (
        <>
          <Note kind="info" testID="auto-saved">
            یک ساعت حرکت نکردی، پس سفر را تا همان جا که ایستادی ذخیره کردم.
          </Note>
          <BigButton
            variant="secondary"
            label="دیدن آن سفر"
            onPress={() => router.push({ pathname: '/rides/[id]', params: { id: autoSavedId } })}
          />
        </>
      )}
      <Txt>
        مسیر، سرعت و ارتفاع فقط روی همین گوشی می‌ماند. صفحه را می‌توانی خاموش کنی. اگر بیش از ۳
        دقیقه بایستی، ساعت سفر هم می‌ایستد.
      </Txt>
      {(bikes.data?.length ?? 0) > 1 &&
        bikes.data!.map((b) => (
          <Choice
            key={b.id}
            on={b.id === bike?.id}
            onPress={() => setPicked(b.id)}
            testID={`ride-bike-${b.id}`}
          >
            <Txt>{bikeName(b)}</Txt>
          </Choice>
        ))}
      {!bike && <Txt tone="muted">موتوری در گاراژ نیست، پس مصرف بنزین را نشان نمی‌دهم.</Txt>}
      <ToggleRow
        label="تشخیص تصادف"
        value={crash}
        onChange={(on) => {
          crashSetting.set(on);
          setCrash(on);
        }}
        testID="crash-switch"
      >
        تشخیص تصادف (آزمایشی). فقط وقتی رکاب روی صفحه باز است کار می‌کند و ممکن است اشتباه کند.
      </ToggleRow>
      <ErrorText>{error}</ErrorText>
      <BigButton
        label="شروع ثبت"
        disabled={busy}
        onPress={() => void start()}
        testID="ride-start"
      />
      <BigButton
        variant="secondary"
        label="سفرهای ثبت‌شده"
        onPress={() => router.push('/rides')}
        testID="ride-list"
      />
      <BigButton
        variant="secondary"
        label="ثبت قطع می‌شود؟"
        onPress={() => router.push('/battery')}
        testID="open-battery"
      />
    </Screen>
  );
}

const STATUS_FA = {
  waiting: 'منتظر GPS هستم. زیر آسمان باز بایست.',
  going: 'ثبت می‌شود.',
  silent: 'GPS قطع است. ثبت ادامه دارد.',
  paused: 'ثبت را نگه داشته‌ای.',
  stopped: 'بیش از ۳ دقیقه ایستاده‌ای و ساعت سفر ایستاد. راه بیفتی، خودش ادامه می‌دهد.',
} as const;

const STATUS_KIND = {
  waiting: 'warning',
  going: 'success',
  silent: 'warning',
  paused: 'info',
  stopped: 'info',
} as const;

function Recording() {
  const router = useRouter();
  const { recorder, fuelContext } = getAppDeps();
  const { active, stats, last, liveL } = useStore(recorder);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paused = stats?.phase === 'paused';
  const calibration = fuelContext(active?.bikeId ?? null)?.calibration;

  const act = (run: () => Promise<unknown>) => {
    setError(null);
    run().catch(() => setError('انجام نشد. دوباره بزن.'));
  };
  const finish = () => {
    if (!sure) return setSure(true);
    act(async () => {
      const ride = await recorder.getState().finish();
      if (ride) router.replace({ pathname: '/rides/[id]', params: { id: ride.id } });
    });
  };

  // the recorder refreshes once a second, so this is never far from the clock
  const status = !stats?.startedAt
    ? 'waiting'
    : stats.phase === 'paused' || stats.phase === 'stopped'
      ? stats.phase
      : last && isSilent(last.t)
        ? 'silent'
        : 'going';
  return (
    <Screen title="در حال ثبت سفر" testID="ride-screen">
      {/* always there, so that the buttons don't move under a glove */}
      <Note kind={STATUS_KIND[status]} testID={`ride-${status}`}>
        {STATUS_FA[status]}
      </Note>
      <Txt as="display" testID="ride-distance" adjustsFontSizeToFit numberOfLines={1}>
        {kmExactFa(stats?.distanceM ?? 0)}
      </Txt>
      <Card>
        <Row>
          <Fact label="زمان سفر" value={clockFa(stats?.elapsedS ?? 0)} testID="ride-elapsed" />
          <Fact label="در حرکت" value={clockFa(stats?.movingS ?? 0)} testID="ride-moving" />
        </Row>
        <Row>
          <Fact label="میانگین سرعت" value={kphFa(stats?.avgKph ?? null)} testID="ride-avg" />
          <Fact label="بیشترین سرعت" value={kphFa(stats?.maxKph ?? null)} testID="ride-max" />
        </Row>
        <Row>
          <Fact
            label="مجموع صعود"
            value={stats?.gainM == null ? '—' : `${formatNumberFa(stats.gainM)} متر`}
            testID="ride-gain"
          />
          <Fact
            label="بنزین (تخمینی)"
            value={
              liveL === null || !calibration
                ? '—'
                : `${formatDecimalFa(liveL * calibration.factor)} لیتر`
            }
            testID="ride-fuel"
          />
        </Row>
      </Card>
      {calibration && <Txt tone="muted">{calibrationFa(calibration.calibrated)}</Txt>}
      <ErrorText>{error}</ErrorText>
      {paused ? (
        <BigButton
          label="ادامه"
          onPress={() => act(() => recorder.getState().resume())}
          testID="ride-resume"
        />
      ) : (
        <BigButton
          variant="secondary"
          label="نگه‌داشتن ثبت"
          onPress={() => act(() => recorder.getState().pause())}
          testID="ride-pause"
        />
      )}
      <BigButton
        variant="secondary"
        label="گزارش خطر"
        onPress={() => router.push('/hazard')}
        testID="report-hazard"
      />
      <BigButton
        label={sure ? 'مطمئنی؟ پایان و ذخیره' : 'پایان سفر'}
        onPress={finish}
        testID="ride-finish"
      />
      <BigButton
        variant="danger"
        label="کمک"
        onPress={() => router.push('/sos')}
        testID="ride-sos"
      />
    </Screen>
  );
}

const isSilent = (t: number) => Date.now() - t > 20_000;
