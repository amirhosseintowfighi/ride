import {
  formatDecimalFa,
  formatJalaliDate,
  formatNumberFa,
  toLatinDigits,
  type FuelLogs,
  type UserMotorcycle,
} from '@ride/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { bikeName } from '../HomeScreen';
import { addFill, flushFills, riddenFuel } from '../rides/fills';
import { useSession } from '../session/session';
import { colors, touch, type } from '../theme';
import { BigButton, ErrorText, Field, Screen } from '../ui';

const number = (text: string) =>
  text.trim() ? Number(toLatinDigits(text).replace(/[٫,/]/, '.').replace(/٬/g, '')) : NaN;

const REJECTED = {
  odometer: 'کیلومترش از قبلی کمتر است، در کالیبره حساب نشد.',
  implausible: 'با مسافت جور درنمی‌آید، در کالیبره حساب نشد.',
} as const;

/** After an answer of the account: the bike carries its new factor. */
export function keepFuelLogs(qc: ReturnType<typeof useQueryClient>, answer: FuelLogs) {
  qc.setQueryData(['fuel-logs', answer.bike.id], answer);
  qc.setQueryData<UserMotorcycle[]>(['bikes'], (old) =>
    old?.map((b) => (b.id === answer.bike.id ? answer.bike : b)),
  );
}

export function FuelScreen() {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes(), enabled: online });
  const [picked, setPicked] = useState<string | null>(null);
  const bike = bikes.data?.find((b) => b.id === picked) ?? bikes.data?.[0];
  return (
    <Screen title="بنزین زدم" testID="fuel-screen">
      {(bikes.data?.length ?? 0) > 1 &&
        bikes.data!.map((b) => (
          <Pressable
            key={b.id}
            accessibilityRole="button"
            accessibilityState={{ selected: b.id === bike?.id }}
            onPress={() => setPicked(b.id)}
            style={[styles.bike, b.id === bike?.id && styles.picked]}
          >
            <Text style={type.body}>{bikeName(b)}</Text>
          </Pressable>
        ))}
      {bike ? (
        <FuelForm key={bike.id} bike={bike} online={online} />
      ) : (
        <Text style={type.body}>اول موتورت را در گاراژ اضافه کن.</Text>
      )}
    </Screen>
  );
}

function FuelForm({ bike, online }: { bike: UserMotorcycle; online: boolean }) {
  const api = useApi();
  const qc = useQueryClient();
  const { fills, rides, recorder } = getAppDeps();
  const logs = useQuery({
    queryKey: ['fuel-logs', bike.id],
    queryFn: () => api.fuelLogs(bike.id),
    enabled: online,
  });
  const [liters, setLiters] = useState('');
  const [odometer, setOdometer] = useState('');
  const [full, setFull] = useState(true);
  const [errors, setErrors] = useState<{ liters?: string; odometer?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, setPending] = useState(() => fills.load().pending);
  const mine = pending.filter((p) => p.bikeId === bike.id);
  const { calibration } = bike;

  const save = async () => {
    const [l, km] = [number(liters), number(odometer)];
    const errs: typeof errors = {};
    // a tank is measured to the neck; a little more fits in
    if (!(l > 0 && l <= bike.tankL * 1.2))
      errs.liters = `لیتر باید بین ۰ و ${formatDecimalFa(bike.tankL * 1.2)} باشد.`;
    if (!(km >= 0 && km <= 2_000_000)) errs.odometer = 'کیلومترشمار را وارد کن.';
    else if (bike.odometerKm !== null && km < bike.odometerKm)
      errs.odometer = `از دفعه‌ی قبل (${formatNumberFa(bike.odometerKm)}) کمتر است.`;
    setErrors(errs);
    if (errs.liters || errs.odometer) return;

    // the ride being recorded counts too, as far as it got
    await recorder.getState().sync();
    const { active, stats, liveL } = recorder.getState();
    const now = active &&
      stats &&
      liveL !== null && {
        ...active,
        km: (stats.blocks.at(-1)?.toM ?? 0) / 1000,
        litres: liveL,
      };
    addFill(
      fills,
      [...riddenFuel(rides.list()), ...(now ? [now] : [])],
      bike.id,
      { liters: l, odometerKm: km, fullTank: full },
      logs.data?.logs[0]?.at ?? null,
    );
    setLiters('');
    setOdometer('');
    setSaved(true);
    if (online) {
      const answer = await flushFills(fills, api);
      if (answer) keepFuelLogs(qc, answer);
    }
    setPending(fills.load().pending);
  };

  const remove = async (id: string) => {
    if (removing !== id) return setRemoving(id);
    setError(null);
    try {
      if (pending.some((p) => p.id === id)) {
        const s = fills.load();
        fills.save({ ...s, pending: s.pending.filter((p) => p.id !== id) });
        setPending(fills.load().pending);
      } else keepFuelLogs(qc, await api.deleteFuelLog(bike.id, id));
    } catch (e) {
      setError(errorFa(e));
    }
  };
  const removeButton = (id: string) => (
    <Pressable
      accessibilityRole="button"
      style={styles.remove}
      onPress={() => void remove(id)}
      testID={`remove-fill-${id}`}
    >
      <Text style={[type.body, { color: colors.danger }]}>
        {removing === id ? 'حذف شود؟' : 'حذف'}
      </Text>
    </Pressable>
  );

  return (
    <>
      <Text style={type.body} testID="calibration">
        {calibration.calibrated
          ? `کالیبره شده: ${formatNumberFa(Math.abs(Math.round((calibration.factor - 1) * 100)))}٪ ${calibration.factor >= 1 ? 'بیشتر' : 'کمتر'} از تخمین ما مصرف می‌کند.`
          : `کالیبره نشده. باک را پر کن و بنویس: ${formatNumberFa(calibration.n)} از ۲ فاصله و ${formatNumberFa(calibration.km)} از ۳۰۰ کیلومتر داریم.`}
      </Text>
      <Field
        label="چند لیتر زدی؟"
        value={liters}
        onChangeText={setLiters}
        keyboardType="decimal-pad"
        error={errors.liters}
        testID="fill-liters"
      />
      <Field
        label="کیلومترشمار"
        value={odometer}
        onChangeText={setOdometer}
        keyboardType="numeric"
        error={errors.odometer}
        testID="fill-odometer"
      />
      <View style={styles.full}>
        <Text style={type.body}>باک کاملاً پر شد</Text>
        <Switch
          value={full}
          onValueChange={setFull}
          accessibilityLabel="باک کاملاً پر شد"
          testID="fill-full"
        />
      </View>
      <BigButton label="ثبت" onPress={() => void save()} testID="fill-save" />
      {saved && (
        <Text style={type.body} testID="fill-saved">
          {mine.length ? 'روی گوشی ثبت شد. با اینترنت به حسابت می‌رود.' : 'ثبت شد.'}
        </Text>
      )}
      <ErrorText>{error}</ErrorText>
      {mine.map((p) => (
        <View key={p.id} style={styles.log} testID="pending-fill">
          <View style={styles.logText}>
            <Text style={type.body}>
              {formatDecimalFa(p.body.liters)} لیتر · {formatNumberFa(p.body.odometerKm)} کیلومتر
            </Text>
            <Text style={[type.body, styles.muted]}>
              {p.refused ? 'حسابت این را قبول نکرد. حذفش کن و دوباره بنویس.' : 'منتظر اینترنت'}
            </Text>
          </View>
          {removeButton(p.id)}
        </View>
      ))}
      {logs.data?.logs.map((l) => (
        <View key={l.id} style={styles.log} testID={`fill-${l.id}`}>
          <View style={styles.logText}>
            <Text style={type.body}>
              {formatDecimalFa(l.liters)} لیتر · {formatNumberFa(l.odometerKm)} کیلومتر
            </Text>
            <Text style={[type.body, styles.muted]}>
              {formatJalaliDate(new Date(l.at))}
              {l.fullTank ? '' : ' · باک پر نشد'}
              {l.rejected && ` · ${REJECTED[l.rejected]}`}
            </Text>
          </View>
          {online && removeButton(l.id)}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  bike: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
  },
  picked: { borderColor: colors.primary },
  full: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  log: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingTop: 8,
  },
  logText: { flex: 1 },
  remove: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
