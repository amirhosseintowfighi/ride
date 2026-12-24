import { LocationManager } from '@maplibre/maplibre-react-native';
import {
  formatJalaliDate,
  formatNumberFa,
  formatTehranTime,
  normalizeFa,
  packCategories,
  searchPack,
  t,
  MAX_WAYPOINTS,
  type PlaceCategory,
  type RunSql,
} from '@ride/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi, usePacks } from '../AppContext';
import { errorFa } from '../errors';
import { activePack } from '../packs/store';
import { useSession } from '../session/session';
import { colors, touch, type } from '../theme';
import { useDraft } from '../trips/draft';
import { eighthsFa } from '../trips/format';
import { TripView } from '../trips/TripView';
import { BigButton, ErrorText, Field, Screen, Stepper } from '../ui';
import { PlaceSearch, type SearchHit } from './PlaceSearch';

const PASSENGER_KG = 70;
const UNPAVED = [
  ['any', 'خاکی فرقی ندارد'],
  ['avoid', 'بدون خاکی'],
  ['prefer', 'خاکی بهتر'],
] as const;

/** `initialQuery` opens search straight away: rekab://plan?q=رامسر */
export function PlanScreen({ initialQuery }: { initialQuery?: string }) {
  const api = useApi();
  const router = useRouter();
  const d = useDraft();
  const online = useSession((s) => s.status) === 'online';
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes(), enabled: online });
  const bike = bikes.data?.find((b) => b.id === d.bikeId) ?? bikes.data?.[0];
  const [searching, setSearching] = useState(!!initialQuery);
  const [editPoints, setEditPoints] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const packs = usePacks();
  const installed = useStore(packs, (s) => s.installed);
  const activeRegion = useStore(packs, (s) => s.activeRegion);
  const reload = useStore(packs, (s) => s.reload);
  useEffect(reload, [reload]);
  const pack = activePack({ installed, activeRegion });

  const plan = useMutation({
    mutationFn: (pick: number) =>
      api.planTrip({
        waypoints: d.points.map(({ lat, lon }) => ({ lat, lon })),
        options: {
          preferCurvy: d.preferCurvy,
          unpaved: d.unpaved,
          avoidHighways: d.avoidHighways,
        },
        bikeId: bike?.id ?? null,
        startFuelL: bike ? (bike.tankL * d.eighths) / 8 : null,
        passengerKg: d.passenger ? PASSENGER_KG : 0,
        departAt: d.departInH ? new Date(Date.now() + d.departInH * 3_600_000).toISOString() : null,
        pick,
      }),
    onSuccess: (result) => d.set({ plan: result }),
  });
  const planId = d.plan?.planId;
  const [title, setTitle] = useState<string | null>(null);
  const defaultTitle = (d.title ?? d.points.map((p) => p.name).join(' تا ')).slice(0, 80);
  const save = useMutation({
    // the plan's own id: repeating a save that lost its answer can't make a second trip
    mutationFn: () =>
      api.saveTrip(planId!, { planId: planId!, title: (title ?? '').trim() || defaultTitle }),
    onSuccess: (trip) => {
      getAppDeps().trips.save(trip);
      d.reset();
      router.replace({ pathname: '/trips/[id]', params: { id: trip.id } });
    },
  });

  const addPoint = (p: { name: string; lat: number; lon: number }) => {
    d.setPoints([...d.points, { name: p.name, lat: p.lat, lon: p.lon }]);
    setSearching(false);
  };
  const addHere = async () => {
    setNotice(null);
    const at =
      (await LocationManager.requestPermissions()) &&
      (await LocationManager.getCurrentPosition().catch(() => undefined));
    if (at) addPoint({ name: 'جای فعلی من', lat: at.coords.latitude, lon: at.coords.longitude });
    else setNotice('جایت پیدا نشد. اجازه‌ی موقعیت و GPS گوشی را ببین.');
  };

  if (d.plan) {
    return (
      <Screen title={defaultTitle} testID="plan-result">
        <TripView
          key={d.plan.planId}
          plan={d.plan}
          onPick={online ? (i) => plan.mutate(i) : undefined}
        />
        {plan.isPending && <ActivityIndicator size="large" color={colors.primary} />}
        <ErrorText>{plan.isError ? errorFa(plan.error) : null}</ErrorText>
        <Field
          label="اسم سفر"
          value={title ?? defaultTitle}
          onChangeText={setTitle}
          maxLength={80}
        />
        <ErrorText>{save.isError ? errorFa(save.error) : null}</ErrorText>
        <BigButton
          label={save.isPending ? t('common.loading') : 'ذخیره روی گوشی'}
          disabled={save.isPending}
          onPress={() => save.mutate()}
          testID="save-trip"
        />
        <BigButton
          label="تغییر مسیر"
          variant="secondary"
          onPress={() => d.set({ plan: null })}
          testID="edit-plan"
        />
      </Screen>
    );
  }

  /** the points of a curated route have no names worth reading */
  const folded = d.title !== null && !editPoints;
  const ready = online && d.points.length >= 2 && !plan.isPending && !bikes.isPending;
  return (
    <View style={styles.root}>
      <Screen title="برنامه‌ریزی سفر" testID="plan-screen">
        {!online && (
          <Text style={styles.note} accessibilityRole="alert">
            مسیر تازه آفلاین ممکن نیست. نقطه‌ها می‌مانند؛ وقتی آنلاین شدی همین‌جا مسیر را بساز.
          </Text>
        )}
        {d.title && <Text style={type.title}>{d.title}</Text>}
        {folded && (
          <>
            <Text style={type.body} testID="route-points">
              {formatNumberFa(d.points.length)} نقطه از این مسیر، به ترتیب.
            </Text>
            <BigButton
              label="تغییر نقطه‌ها"
              variant="secondary"
              onPress={() => setEditPoints(true)}
              testID="edit-points"
            />
          </>
        )}
        {!folded &&
          d.points.map((p, i) => (
            <View key={`${p.lat},${p.lon},${i}`} style={styles.point}>
              <Text style={[type.body, styles.muted]}>
                {i === 0 ? 'شروع' : i === d.points.length - 1 ? 'مقصد' : 'توقف'}
              </Text>
              <Text style={[type.title, styles.grow]} numberOfLines={1}>
                {p.name}
              </Text>
              <Pressable
                testID={`remove-point-${i}`}
                accessibilityRole="button"
                accessibilityLabel={`حذف ${p.name}`}
                onPress={() => d.setPoints(d.points.filter((_, j) => j !== i))}
                style={styles.small}
              >
                <Text style={type.title}>×</Text>
              </Pressable>
            </View>
          ))}
        {d.points.length < MAX_WAYPOINTS && (
          <>
            {!pack && !online && (
              <Text style={type.body}>
                شهرها و جاها را از نقشه‌ی روی گوشی پیدا می‌کنیم. اول یک نقشه دانلود کن.
              </Text>
            )}
            <BigButton
              label={
                !pack && !online ? 'دانلود نقشه' : d.points.length ? 'افزودن نقطه' : 'انتخاب شروع'
              }
              variant={d.points.length >= 2 ? 'secondary' : undefined}
              onPress={() => (pack || online ? setSearching(true) : router.push('/packs'))}
              testID="add-point"
            />
            <BigButton
              label="جای فعلی من"
              variant="secondary"
              onPress={() => void addHere()}
              testID="add-here"
            />
          </>
        )}
        {d.points.length >= 2 && (
          <BigButton
            label="برعکس کردن مسیر"
            variant="secondary"
            onPress={() => d.setPoints([...d.points].reverse())}
            testID="reverse-points"
          />
        )}
        <ErrorText>{notice}</ErrorText>

        <View style={styles.options}>
          <Option
            label={t('route.preferCurvy')}
            on={d.preferCurvy}
            onPress={() => d.set({ preferCurvy: !d.preferCurvy })}
            testID="option-curvy"
          />
          <Option
            label={t('route.avoidHighways')}
            on={d.avoidHighways}
            onPress={() => d.set({ avoidHighways: !d.avoidHighways })}
            testID="option-highways"
          />
          {UNPAVED.map(([key, label]) => (
            <Option
              key={key}
              radio
              label={label}
              on={d.unpaved === key}
              onPress={() => d.set({ unpaved: key })}
              testID={`option-unpaved-${key}`}
            />
          ))}
          <Option
            label="ترک‌نشین دارم"
            on={d.passenger}
            onPress={() => d.set({ passenger: !d.passenger })}
            testID="option-passenger"
          />
        </View>
        <Text style={[type.body, styles.muted]}>آزادراه همیشه کنار گذاشته می‌شود.</Text>

        {bikes.data && bikes.data.length > 1 && (
          <View style={styles.options}>
            {bikes.data.map((b) => (
              <Option
                key={b.id}
                radio
                label={b.nickname ?? `${b.model.make} ${b.model.model}`}
                on={b.id === bike?.id}
                onPress={() => d.set({ bikeId: b.id })}
                testID={`option-bike-${b.id}`}
              />
            ))}
          </View>
        )}
        {bike && (
          <Stepper
            label="بنزین الان"
            value={d.eighths}
            onChange={(eighths) => d.set({ eighths })}
            step={1}
            min={0}
            max={8}
            format={eighthsFa}
          />
        )}
        <Stepper
          label="حرکت"
          value={d.departInH}
          onChange={(departInH) => d.set({ departInH })}
          step={1}
          min={0}
          max={72}
          format={(h) => {
            if (h === 0) return 'همین حالا';
            const at = new Date(now + h * 3_600_000);
            return `${formatTehranTime(at)}، ${formatJalaliDate(at)}`;
          }}
        />

        <ErrorText>{plan.isError ? errorFa(plan.error) : null}</ErrorText>
        <BigButton
          label={plan.isPending ? t('common.loading') : 'مسیر را بساز'}
          disabled={!ready}
          onPress={() => plan.mutate(0)}
          testID="make-plan"
        />
      </Screen>
      {searching && (
        <PointSearch
          key={pack?.path ?? ''}
          path={pack?.path ?? null}
          online={online}
          initialQuery={initialQuery}
          onPick={addPoint}
          onClose={() => setSearching(false)}
        />
      )}
    </View>
  );
}

function usePackCategories(db: { run: RunSql } | null) {
  const [categories, setCategories] = useState<PlaceCategory[]>();
  useEffect(() => {
    let live = true;
    if (db)
      void packCategories(db.run).then(
        (c) => live && setCategories(c),
        () => {}, // results then show without their kind
      );
    return () => {
      live = false;
    };
  }, [db]);
  return categories;
}

/** The map on the phone first, then the service, unless the phone has a place with exactly this name. */
function PointSearch({
  path,
  online,
  initialQuery,
  onPick,
  onClose,
}: {
  path: string | null;
  online: boolean;
  initialQuery?: string;
  onPick: (p: { name: string; lat: number; lon: number }) => void;
  onClose: () => void;
}) {
  const api = useApi();
  const db = useMemo(() => {
    try {
      return path ? getAppDeps().openIndex(path) : null;
    } catch {
      return null;
    }
  }, [path]);
  useEffect(() => () => db?.close(), [db]);
  const categories = usePackCategories(db);
  const latest = useRef<string | null>(null);
  useEffect(() => () => void (latest.current = null), []); // closed: nothing more to ask online
  const search = async (q: string): Promise<SearchHit[]> => {
    latest.current = q;
    return db ? searchPack(db.run, q) : [];
  };
  const more = async (q: string, found: SearchHit[]): Promise<SearchHit[] | null> => {
    const name = normalizeFa(q);
    if (!online || name.length < 2 || found.some((h) => normalizeFa(h.name) === name)) return null;
    await new Promise((r) => setTimeout(r, 400)); // once typing pauses
    if (latest.current !== q) return null;
    const { provider, hits } = await api.geocode(q.trim());
    return hits.map((h, i) => ({
      kind: 'online',
      id: `online-${i}`,
      name: h.name,
      lat: h.lat,
      lon: h.lon,
      detail: provider === 'mock' ? 'جای تقریبی، فقط برای نمایش' : h.region,
    }));
  };
  return (
    <PlaceSearch
      categories={categories}
      initialQuery={initialQuery}
      search={search}
      more={more}
      onPick={onPick}
      onClose={onClose}
      emptyText="پیدا نشد."
    />
  );
}

function Option({
  label,
  on,
  onPress,
  testID,
  radio,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID: string;
  radio?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole={radio ? 'radio' : 'switch'}
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.option, on && styles.optionOn]}
    >
      <Text style={[type.body, on && styles.optionOnText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  muted: { color: colors.muted },
  note: { ...type.body, padding: 12, borderRadius: 12, backgroundColor: '#FEF3C7' },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  small: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: touch.min,
    borderRadius: 32,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  optionOn: { backgroundColor: colors.text, borderColor: colors.text },
  optionOnText: { color: colors.primaryText },
});
