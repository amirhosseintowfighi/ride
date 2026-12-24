import { Camera, GeoJSONSource, Layer, Map } from '@maplibre/maplibre-react-native';
import { fuelRange, planFuelStops } from '@ride/models';
import {
  formatJalaliDate,
  formatDecimalFa,
  formatNumberFa,
  formatTehranTime,
  planCreditsFa,
  type PlanWarning,
  type TripPlan,
} from '@ride/shared';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';
import { usePacks } from '../AppContext';
import { MAP_ATTRIBUTION, mapStyle } from '../map/style';
import { activePack } from '../packs/store';
import { colors, fonts, touch, type } from '../theme';
import { Stepper } from '../ui';
import { ElevationChart } from './ElevationChart';
import {
  agoFa,
  ALERT_FA,
  durationFa,
  eighthsFa,
  FACTOR_FA,
  kmFa,
  preferenceNoteFa,
  WARNING_FA,
} from './format';

/** Everything about a planned trip. Works from the plan alone, so also offline. */
export function TripView({
  plan,
  onPick,
}: {
  plan: TripPlan;
  /** plan another alternative in full; needs the API */
  onPick?: (index: number) => void;
}) {
  const [startL, setStartL] = useState(plan.fuel?.startL ?? 0);
  const fuel = useMemo(() => {
    if (!plan.fuel) return null;
    const { reserveL, tankL, cumHighL, stations } = plan.fuel;
    const curve = { distM: plan.profile.distM, cumHighL, startL, reserveL };
    return { range: fuelRange(curve), stops: planFuelStops({ ...curve, tankL, stations }) };
  }, [plan, startL]);
  const note = preferenceNoteFa(plan);
  const credits = planCreditsFa(plan);
  const { difficulty, elevation, weather } = plan;

  return (
    <View style={styles.root} testID="trip-view">
      <Warnings of={plan.warnings.filter((w) => SAFETY.has(w))} />

      <RouteMap geometry={plan.geometry} />

      {onPick && plan.alternatives.length > 1 && (
        <View style={styles.row}>
          {plan.alternatives.map((a, i) => (
            <Pressable
              key={i}
              testID={`alternative-${i}`}
              accessibilityRole="button"
              accessibilityState={{ selected: i === plan.picked }}
              onPress={() => i !== plan.picked && onPick(i)}
              style={[styles.alternative, i === plan.picked && styles.picked]}
            >
              <Text style={styles.bold}>{kmFa(a.distanceM)}</Text>
              <Text style={type.body}>{durationFa(a.durationS)}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.row}>
        <Fact label="مسافت" value={kmFa(plan.distanceM)} testID="trip-distance" />
        <Fact label="زمان سواری" value={durationFa(plan.durationS)} testID="trip-duration" />
      </View>
      <Text style={[type.body, styles.muted]}>
        حرکت {formatJalaliDate(new Date(plan.departAt))}، ساعت{' '}
        {formatTehranTime(new Date(plan.departAt))}. رسیدن حدود{' '}
        {formatTehranTime(new Date(plan.arriveAt))}، بدون توقف.
      </Text>

      <Section title="سختی">
        <Text style={type.title} testID="trip-difficulty">
          {formatDecimalFa(difficulty.score)} از {formatNumberFa(10)}
        </Text>
        {difficulty.breakdown.map((f) => (
          <View key={f.key} style={styles.factor} testID={`factor-${f.key}`}>
            <Text style={[type.body, styles.factorName]}>{FACTOR_FA[f.key] ?? f.key}</Text>
            {f.sub === null ? (
              <Text style={[type.body, styles.muted]}>نامشخص</Text>
            ) : (
              <View style={styles.bar}>
                <View style={[styles.fill, { width: `${Math.round(f.sub * 100)}%` }]} />
              </View>
            )}
          </View>
        ))}
      </Section>

      {plan.droppedMotorway > 0 && (
        <Text style={type.body}>
          {formatNumberFa(plan.droppedMotorway)} مسیر از آزادراه می‌گذشت و کنار گذاشته شد.
        </Text>
      )}
      {note && (
        <Text style={styles.warning} testID="preference-note">
          {note}
        </Text>
      )}
      <Warnings of={plan.warnings.filter((w) => !SAFETY.has(w))} />

      {elevation && plan.profile.elevationM && (
        <Section title="ارتفاع">
          <ElevationChart
            distM={plan.profile.distM}
            elevationM={plan.profile.elevationM}
            marksM={fuel?.stops.stops.map((s) => s.atM)}
          />
          <Text style={type.body} testID="trip-elevation">
            صعود {formatNumberFa(elevation.gainM)} متر · بلندترین نقطه{' '}
            {formatNumberFa(elevation.maxM)} متر
          </Text>
        </Section>
      )}

      <Section title="بنزین">
        {plan.fuel && fuel ? (
          <>
            <Text style={type.title} testID="fuel-range">
              {formatDecimalFa(plan.fuel.lowL)} تا {formatDecimalFa(plan.fuel.highL)} لیتر
            </Text>
            <Text style={type.body}>
              {formatDecimalFa(plan.fuel.per100.low)} تا {formatDecimalFa(plan.fuel.per100.high)}{' '}
              لیتر در صد کیلومتر
            </Text>
            {!plan.fuel.calibrated && (
              <Text style={[type.body, styles.muted]} testID="fuel-uncalibrated">
                کالیبره نشده · تخمین مهندسی
              </Text>
            )}
            <Stepper
              label="بنزین در شروع"
              value={startL}
              onChange={setStartL}
              step={plan.fuel.tankL / 8}
              min={0}
              max={plan.fuel.tankL}
              format={(l) => eighthsFa(Math.round((l / plan.fuel!.tankL) * 8))}
            />
            <FuelAdvice plan={plan.fuel} {...fuel} />
          </>
        ) : (
          <Text style={type.body}>برای حساب بنزین، موتورت را به گاراژ اضافه کن.</Text>
        )}
      </Section>

      {weather && (
        <Section title="هوای مسیر">
          {weather.score && (
            <Text style={type.title} testID="weather-score">
              امتیاز {formatNumberFa(weather.score.score)} از {formatNumberFa(100)}
            </Text>
          )}
          {weather.alerts.map((a, i) => (
            <Text key={i} style={styles.warning} testID={`alert-${a.kind}`}>
              {ALERT_FA[a.kind](a.worst)}، کیلومتر {formatNumberFa(Math.round(a.fromM / 1000))}
              {a.toM > a.fromM ? ` تا ${formatNumberFa(Math.round(a.toM / 1000))}` : ''}
            </Text>
          ))}
          {weather.score && !weather.alerts.length && (
            <Text style={type.body}>هشداری برای این مسیر نیست.</Text>
          )}
          <WeatherAge fetchedAt={weather.fetchedAt} />
        </Section>
      )}
      {credits.length > 0 && (
        <Text style={styles.attribution} testID="credits">
          {credits.join('\n')}
        </Text>
      )}
    </View>
  );
}

/** Before anything else; the rest must not push distance and time off the first screen. */
const SAFETY: ReadonlySet<PlanWarning> = new Set<PlanWarning>([
  'mock_geometry',
  'motorway_unchecked',
  'motorcycle_profile_not_supported',
]);

const Warnings = ({ of }: { of: PlanWarning[] }) =>
  of.map((w) => (
    <Text key={w} style={styles.warning} testID={`warning-${w}`}>
      {WARNING_FA[w]}
    </Text>
  ));

function FuelAdvice({
  plan,
  range,
  stops,
}: {
  plan: NonNullable<TripPlan['fuel']>;
  range: ReturnType<typeof fuelRange>;
  stops: ReturnType<typeof planFuelStops>;
}) {
  return (
    <>
      {stops.stops.map((s) => {
        const station = plan.stations.find((x) => x.id === s.id);
        return (
          <View key={s.id} style={styles.stop} testID={`fuel-stop-${s.id}`}>
            <Text style={styles.bold}>{station?.name}</Text>
            <Text style={type.body}>
              کیلومتر {formatNumberFa(Math.round(s.atM / 1000))} · حدود {formatDecimalFa(s.fillL)}{' '}
              لیتر بزن · {formatDecimalFa(s.detourM / 1000)} کیلومتر راه اضافه (تخمینی)
            </Text>
            {!station?.fuelTypes.length && (
              <Text style={[type.body, styles.muted]}>نوع سوخت معلوم نیست. قبلش زنگ بزن.</Text>
            )}
          </View>
        );
      })}
      {stops.feasible ? (
        stops.stops.length === 0 && (
          <Text style={type.body} testID="fuel-after">
            نیازی به بنزین زدن نیست. بعد از مسیر هم حدود{' '}
            {formatNumberFa(Math.floor(range.kmAfterRoute))} کیلومتر تا ذخیره داری.
          </Text>
        )
      ) : (
        <Text style={styles.danger} accessibilityRole="alert" testID="fuel-problem">
          {stops.problem === 'start_below_reserve'
            ? 'بنزینت همین حالا از ذخیره کمتر است. اول بنزین بزن.'
            : `بعد از ${formatNumberFa(Math.floor((stops.reserveAtM ?? 0) / 1000))} کیلومتر به ذخیره می‌رسی و در داده‌های ما پمپ‌بنزین دیگری در دسترس نیست. از محلی‌ها بپرس یا بنزین همراه ببر.`}
        </Text>
      )}
    </>
  );
}

function WeatherAge({ fetchedAt }: { fetchedAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Text style={[type.body, styles.muted]} testID="weather-age">
      پیش‌بینی {agoFa(fetchedAt, now)} گرفته شده است.
    </Text>
  );
}

function RouteMap({ geometry }: { geometry: TripPlan['geometry'] }) {
  const store = usePacks();
  const installed = useStore(store, (s) => s.installed);
  const reload = useStore(store, (s) => s.reload);
  useEffect(reload, [reload]);
  const first = geometry[0]!;
  const pack = activePack({ installed, activeRegion: null }, { lon: first[0], lat: first[1] });
  const style = useMemo(() => mapStyle(pack ? `${pack.path}/tiles.pmtiles` : null), [pack]);
  const line = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: geometry },
    }),
    [geometry],
  );
  const bounds = useMemo(() => {
    let [w, s, e, n] = [180, 90, -180, -90];
    for (const [lon, lat] of geometry) {
      w = Math.min(w, lon);
      s = Math.min(s, lat);
      e = Math.max(e, lon);
      n = Math.max(n, lat);
    }
    return [w, s, e, n] as [number, number, number, number];
  }, [geometry]);
  return (
    <View>
      <Map style={styles.map} mapStyle={style} attribution={false} logo={false}>
        <Camera
          initialViewState={{ bounds, padding: { top: 24, right: 24, bottom: 24, left: 24 } }}
        />
        <GeoJSONSource id="route" data={line} testID="route-line">
          <Layer
            id="route-casing"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': '#FFFFFF', 'line-width': 9 }}
          />
          <Layer
            id="route-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': '#1D4ED8', 'line-width': 5 }}
          />
        </GeoJSONSource>
      </Map>
      {pack && <Text style={styles.attribution}>{MAP_ATTRIBUTION}</Text>}
    </View>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View style={styles.fact}>
      <Text style={[type.body, styles.muted]}>{label}</Text>
      <Text style={type.title} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.bold} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const note = { ...type.body, padding: 12, borderRadius: 12 } as const;
const styles = StyleSheet.create({
  root: { gap: 16 },
  muted: { color: colors.muted },
  bold: { ...type.body, fontFamily: fonts.bold, fontSize: 20 },
  warning: { ...note, backgroundColor: '#FEF3C7' },
  danger: { ...note, backgroundColor: '#FEE2E2', color: colors.danger },
  map: { height: 260 },
  attribution: { ...type.body, fontSize: 12, color: colors.muted },
  row: { flexDirection: 'row', gap: 12 },
  fact: { flex: 1 },
  alternative: {
    flex: 1,
    minHeight: touch.min,
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
  },
  picked: { borderColor: colors.primary },
  section: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: colors.border },
  factor: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  factorName: { width: 130 },
  bar: { flex: 1, height: 12, borderRadius: 6, backgroundColor: '#F4F4F5' },
  fill: { height: 12, borderRadius: 6, backgroundColor: colors.primary },
  stop: { gap: 4, padding: 12, borderRadius: 12, borderWidth: 2, borderColor: colors.ok },
});
