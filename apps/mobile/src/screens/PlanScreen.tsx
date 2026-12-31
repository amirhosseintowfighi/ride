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
import { space } from '@ride/ui';
import { ActivityIndicator, View } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi, usePacks } from '../AppContext';
import { errorFa } from '../errors';
import { activePack } from '../packs/store';
import { useSession } from '../session/session';
import { Contour } from '../design/art';
import { Glass, GlassScene } from '../design/Glass';
import { themed, Txt, useTheme } from '../design/theme';
import { useDraft } from '../trips/draft';
import { eighthsFa } from '../trips/format';
import { TripView } from '../trips/TripView';
import { BigButton, Card, Chip, ErrorText, Field, IconButton, Note, Screen, Stepper } from '../ui';
import { PlaceSearch, type SearchHit } from './PlaceSearch';

const PASSENGER_KG = 70;
const UNPAVED = [
  ['any', 'خاکی فرقی ندارد'],
  ['avoid', 'بدون خاکی'],
  ['prefer', 'خاکی بهتر'],
] as const;

/** `initialQuery` opens search straight away: rekab://plan?q=رامسر */
export function PlanScreen({ initialQuery }: { initialQuery?: string }) {
  const s = useStyles();
  const { c } = useTheme();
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
        {plan.isPending && <ActivityIndicator size="large" color={c.accent} />}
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
    <View style={s.root}>
      <Screen title="برنامه‌ریزی سفر" testID="plan-screen">
        {!online && (
          <Note kind="info" alert>
            مسیر تازه آفلاین ممکن نیست. نقطه‌ها می‌مانند؛ وقتی آنلاین شدی همین‌جا مسیر را بساز.
          </Note>
        )}
        <GlassScene style={s.points} background={<Contour opacity={0.06} />}>
          <Glass style={s.glass}>
            {d.title && <Txt as="h2">{d.title}</Txt>}
            {folded && (
              <>
                <Txt testID="route-points">
                  {formatNumberFa(d.points.length)} نقطه از این مسیر، به ترتیب.
                </Txt>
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
                <View key={`${p.lat},${p.lon},${i}`} style={s.point}>
                  <Txt style={s.role}>
                    {i === 0 ? 'شروع' : i === d.points.length - 1 ? 'مقصد' : 'توقف'}
                  </Txt>
                  <Txt as="h2" style={s.grow} numberOfLines={1}>
                    {p.name}
                  </Txt>
                  <IconButton
                    icon="close"
                    label={`حذف ${p.name}`}
                    onPress={() => d.setPoints(d.points.filter((_, j) => j !== i))}
                    testID={`remove-point-${i}`}
                  />
                </View>
              ))}
            {d.points.length < MAX_WAYPOINTS && (
              <>
                {!pack && !online && (
                  <Txt>شهرها و جاها را از نقشه‌ی روی گوشی پیدا می‌کنیم. اول یک نقشه دانلود کن.</Txt>
                )}
                <BigButton
                  label={
                    !pack && !online
                      ? 'دانلود نقشه'
                      : d.points.length
                        ? 'افزودن نقطه'
                        : 'انتخاب شروع'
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
          </Glass>
        </GlassScene>
        <ErrorText>{notice}</ErrorText>

        <Card>
          <View style={s.options}>
            <Chip
              label={t('route.preferCurvy')}
              on={d.preferCurvy}
              onPress={() => d.set({ preferCurvy: !d.preferCurvy })}
              testID="option-curvy"
            />
            <Chip
              label={t('route.avoidHighways')}
              on={d.avoidHighways}
              onPress={() => d.set({ avoidHighways: !d.avoidHighways })}
              testID="option-highways"
            />
            {UNPAVED.map(([key, label]) => (
              <Chip
                key={key}
                radio
                label={label}
                on={d.unpaved === key}
                onPress={() => d.set({ unpaved: key })}
                testID={`option-unpaved-${key}`}
              />
            ))}
            <Chip
              label="ترک‌نشین دارم"
              on={d.passenger}
              onPress={() => d.set({ passenger: !d.passenger })}
              testID="option-passenger"
            />
          </View>
          <Txt tone="muted">آزادراه همیشه کنار گذاشته می‌شود.</Txt>
        </Card>

        {bikes.data && bikes.data.length > 1 && (
          <View style={s.options}>
            {bikes.data.map((b) => (
              <Chip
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
        <Card>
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
        </Card>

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

const useStyles = themed((c) => ({
  root: { flex: 1 },
  grow: { flex: 1 },
  /** the lines show around the glass */
  points: { margin: -space[2], padding: space[2] },
  glass: { padding: space[3], gap: space[2] },
  role: { minWidth: 40 },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderBottomWidth: 1,
    borderColor: c.line,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
}));
