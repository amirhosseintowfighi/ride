import { Camera, GeoJSONSource, Layer, Map, UserLocation } from '@maplibre/maplibre-react-native';
import { sentence } from '@ride/nav';
import { formatTehranTime, t, type SavedTrip } from '@ride/shared';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { getAppDeps, useApi, usePacks } from '../AppContext';
import { MAP_ATTRIBUTION, mapStyle, routePaint } from '../map/style';
import { createNavigator, type Navigator, type NavigatorState } from '../nav/navigator';
import { TurnArrow } from '../nav/TurnArrow';
import { activePack } from '../packs/store';
import { useSession } from '../session/session';
import { colors, fonts, touch, type } from '../theme';
import { durationFa, nearFa } from '../trips/format';
import { BigButton, Screen } from '../ui';

/** Turn-by-turn along a trip that is on the phone. */
export function NavScreen({ id }: { id: string }) {
  const router = useRouter();
  const [trip] = useState(() => getAppDeps().trips.get(id));
  if (!trip) {
    return (
      <Screen title="مسیریابی" testID="nav-missing">
        <Text style={type.body}>این سفر روی گوشی نیست. اول با اینترنت بازش کن.</Text>
        <BigButton label="سفرها" onPress={() => router.replace('/trips')} testID="nav-to-trips" />
      </Screen>
    );
  }
  return <Navigation trip={trip} />;
}

/** The emulator run reads these lines; there is never a position in them. */
const log = __DEV__
  ? // console.warn would cover the buttons with the dev build's yellow box
    // eslint-disable-next-line no-console
    (line: string) => console.info(`RIDE_NAV ${line}`)
  : undefined;

function useNavigator({ plan }: SavedTrip): Navigator {
  const api = useApi();
  const [navigator] = useState(() => {
    const { positions, voice } = getAppDeps();
    return createNavigator({
      route: plan,
      positions,
      voice,
      reroute: (waypoints) => api.reroute({ waypoints, options: plan.options }),
      online: () => useSession.getState().status === 'online',
      log,
    });
  });
  useEffect(() => {
    void navigator.start();
    return () => navigator.stop();
  }, [navigator]);
  return navigator;
}

function Navigation({ trip }: { trip: SavedTrip }) {
  useKeepAwake();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const navigator = useNavigator(trip);
  const s = useStore(navigator.store);
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/trips/${trip.id}`));

  if (s.allowed === false) {
    return (
      <Screen title="مسیریابی" testID="nav-denied">
        <Text style={type.body}>
          بدون موقعیت دقیق گوشی نمی‌شود راه را نشان داد. در تنظیمات، موقعیت «دقیق» را برای رکاب باز
          کن.
        </Text>
        <BigButton
          label={t('common.retry')}
          onPress={() => void navigator.start()}
          testID="nav-retry"
        />
        <BigButton
          label="تنظیمات گوشی"
          variant="secondary"
          onPress={() => void Linking.openSettings()}
          testID="nav-settings"
        />
        <BigButton label="برگشت" variant="secondary" onPress={leave} testID="nav-back" />
      </Screen>
    );
  }
  const { nav } = s;
  return (
    <View style={styles.root} testID="nav-screen">
      <StatusBar style="light" />
      <View style={[styles.top, { paddingTop: insets.top + 8 }, panelColor(s)]}>
        <Panel s={s} />
      </View>
      <Strips s={s} />
      <NavMap geometry={s.geometry} located={nav.shown !== null} />
      <View style={styles.bottom}>
        {nav.phase === 'arrived' ? (
          <BigButton label="تمام" onPress={leave} testID="nav-done" />
        ) : (
          <>
            <Remaining s={s} />
            <View style={styles.row}>
              <MuteButton s={s} onPress={() => navigator.mute(!s.muted)} />
              <Pressable
                testID="report-hazard"
                accessibilityRole="button"
                accessibilityLabel="گزارش خطر"
                onPress={() => router.push('/hazard')}
                style={({ pressed }) => [styles.button, pressed && styles.dim]}
              >
                <Text style={styles.buttonText}>خطر</Text>
              </Pressable>
              <EndButton onEnd={leave} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const panelColor = ({ nav }: NavigatorState) => ({
  backgroundColor:
    nav.phase === 'off_route' || nav.phase === 'rerouting'
      ? colors.danger
      : nav.phase === 'arrived'
        ? colors.ok
        : colors.text,
});

/** One thing at a time, readable at a glance: what to do, and how far. */
function Panel({ s: { nav } }: { s: NavigatorState }) {
  const { phase, next, then, back } = nav;
  if (phase === 'arrived')
    return (
      <Line arrow={<TurnArrow arrow="arrive" size={96} color="#FFFFFF" />}>
        <Text style={styles.distance} testID="nav-action">
          به مقصد رسیدی
        </Text>
      </Line>
    );
  if (phase === 'off_route' || phase === 'rerouting')
    return (
      <>
        <Line
          arrow={
            back && back.turnDeg !== null ? (
              <TurnArrow arrow="straight" size={96} color="#FFFFFF" rotate={back.turnDeg} />
            ) : null
          }
        >
          <Text style={styles.distance} testID="nav-distance">
            {back ? nearFa(back.distanceM) : ''}
          </Text>
          <Text style={styles.action} testID="nav-action">
            تا مسیر
          </Text>
        </Line>
        {phase === 'rerouting' && (
          <Text style={styles.action} testID="nav-rerouting">
            مسیر جدید حساب می‌شود…
          </Text>
        )}
        {nav.offline && (
          <>
            <Text style={styles.action} testID="nav-offline">
              {t('nav.offlineRerouteUnavailable')}
            </Text>
            <Text style={styles.small} testID="nav-queued">
              {t('nav.rerouteQueued')}
            </Text>
          </>
        )}
      </>
    );
  if (phase === 'locating')
    return (
      <Text style={styles.action} testID="nav-locating">
        دنبال موقعیت تو می‌گردیم…
      </Text>
    );
  if (!next)
    return (
      <Line arrow={<TurnArrow arrow="straight" size={96} color="#FFFFFF" />}>
        <Text style={styles.action} testID="nav-action">
          مسیر را ادامه بده
        </Text>
      </Line>
    );
  return (
    <>
      <Line arrow={<TurnArrow arrow={next.arrow} size={96} color="#FFFFFF" />}>
        <Text style={styles.distance} testID="nav-distance">
          {nearFa(next.inM)}
        </Text>
        <Text style={styles.action} numberOfLines={2} testID="nav-action">
          {sentence(next.soon)}
        </Text>
      </Line>
      {next.roadName && (
        <Text style={styles.small} numberOfLines={1} testID="nav-road">
          {next.roadName}
        </Text>
      )}
      {then && (
        <View style={styles.then} testID="nav-then">
          <Text style={styles.small}>و بعد</Text>
          <TurnArrow arrow={then.arrow} size={36} color="#FFFFFF" />
          <Text style={styles.small}>{sentence(then.soon)}</Text>
        </View>
      )}
    </>
  );
}

function Line({ arrow, children }: { arrow: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.line}>
      {arrow}
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

/** What the rider must know about the guide itself. */
function Strips({ s }: { s: NavigatorState }) {
  return (
    <>
      {s.warnings.includes('mock_geometry') && (
        <View style={styles.strip}>
          <Text style={type.body} testID="nav-mock">
            مسیر نمایشی است، نه جاده‌ی واقعی. دنبالش نرو.
          </Text>
        </View>
      )}
      {s.warnings.includes('motorway_unchecked') && (
        <View style={styles.strip}>
          <Text style={type.body} testID="nav-motorway">
            شاید این مسیر از آزادراه بگذرد. تابلوها را ببین.
          </Text>
        </View>
      )}
      {s.nav.gpsLost && (
        <View style={styles.strip}>
          <Text style={type.body} accessibilityRole="alert" testID="nav-gps-lost">
            موقعیت پیدا نیست. فاصله‌ها به‌روز نیست.
          </Text>
        </View>
      )}
    </>
  );
}

function Remaining({ s: { nav } }: { s: NavigatorState }) {
  const arrival = new Date(Date.now() + nav.remainingS * 1000);
  return (
    <View style={styles.row}>
      <Text style={styles.fact} testID="nav-remaining">
        {nearFa(nav.remainingM)}
      </Text>
      <Text style={styles.fact} testID="nav-time">
        {durationFa(nav.remainingS)}
      </Text>
      <Text style={styles.fact} testID="nav-arrival">
        رسیدن {formatTehranTime(arrival)}
      </Text>
    </View>
  );
}

function MuteButton({ s, onPress }: { s: NavigatorState; onPress: () => void }) {
  // no Persian voice on this phone: say so instead of offering a switch that does nothing
  const silent = s.voice === 'text';
  return (
    <Pressable
      testID="nav-mute"
      accessibilityRole="switch"
      accessibilityState={{ checked: !s.muted && !silent, disabled: silent }}
      accessibilityLabel="صدای راهنما"
      disabled={silent}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        s.muted && styles.on,
        (pressed || silent) && styles.dim,
      ]}
    >
      <Text style={[styles.buttonText, s.muted && styles.onText]}>
        {silent ? 'فقط نوشته' : s.muted ? 'صدا قطع است' : 'قطع صدا'}
      </Text>
    </Pressable>
  );
}

const CONFIRM_MS = 4000;
/** A glove that brushes the screen must not end the ride. */
function EndButton({ onEnd }: { onEnd: () => void }) {
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!asked) return;
    const timer = setTimeout(() => setAsked(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [asked]);
  return (
    <Pressable
      testID="nav-end"
      accessibilityRole="button"
      onPress={() => (asked ? onEnd() : setAsked(true))}
      style={({ pressed }) => [styles.button, asked && styles.sure, pressed && styles.dim]}
    >
      <Text style={[styles.buttonText, asked && styles.onText]}>
        {asked ? 'تمام شود؟' : 'پایان'}
      </Text>
    </Pressable>
  );
}

/**
 * `located`: a position has come in. Asked to follow before that, MapLibre logs an error; and a camera
 * that starts without following reports «not following», as if the rider had moved the map. So
 * following starts with a new camera.
 */
function NavMap({ geometry, located }: { geometry: NavigatorState['geometry']; located: boolean }) {
  const store = usePacks();
  const installed = useStore(store, (s) => s.installed);
  const reload = useStore(store, (s) => s.reload);
  useEffect(reload, [reload]);
  const [follow, setFollow] = useState(true);
  const [lon, lat] = geometry[0]!;
  const pack = activePack({ installed, activeRegion: null }, { lon, lat });
  // riding screens are dark by day too
  const style = useMemo(() => mapStyle(pack ? `${pack.path}/tiles.pmtiles` : null, 'dark'), [pack]);
  const line = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: geometry.map(([x, y]) => [x, y]) },
    }),
    [geometry],
  );
  return (
    <View style={styles.flex}>
      <Map style={styles.flex} mapStyle={style} attribution={false} logo={false}>
        {located ? (
          <Camera
            key="follow"
            initialViewState={{ center: [lon, lat], zoom: 15 }}
            trackUserLocation={follow ? 'course' : undefined}
            onTrackUserLocationChange={(e) => {
              if (!e.nativeEvent.trackUserLocation) setFollow(false); // moved by hand
            }}
          />
        ) : (
          <Camera key="start" initialViewState={{ center: [lon, lat], zoom: 15 }} />
        )}
        <GeoJSONSource id="route" data={line} testID="nav-line">
          <Layer
            id="route-casing"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={ROUTE.casing}
          />
          <Layer
            id="route-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={ROUTE.line}
          />
        </GeoJSONSource>
        {located && <UserLocation heading />}
      </Map>
      {!follow && (
        <Pressable
          testID="nav-follow"
          accessibilityRole="button"
          onPress={() => setFollow(true)}
          style={[styles.button, styles.follow]}
        >
          <Text style={styles.buttonText}>جای من</Text>
        </Pressable>
      )}
      {pack && <Text style={styles.attribution}>{MAP_ATTRIBUTION}</Text>}
    </View>
  );
}

const ROUTE = routePaint('dark', true);
const white = { color: '#FFFFFF' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  top: { paddingHorizontal: 16, paddingBottom: 12, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  distance: { ...type.huge, ...white },
  action: { ...type.title, ...white, fontSize: 26 },
  small: { ...type.body, ...white, fontSize: 20 },
  then: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  strip: { paddingHorizontal: 16, paddingVertical: 6, backgroundColor: '#FEF3C7' },
  bottom: { padding: 12, gap: 8, backgroundColor: colors.bg },
  row: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  fact: { ...type.body, fontFamily: fonts.bold, fontSize: 20 },
  button: {
    flex: 1,
    minHeight: touch.primary,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  buttonText: { textAlign: 'center', ...type.body, fontFamily: fonts.bold, fontSize: 22 },
  on: { backgroundColor: colors.text, borderColor: colors.text },
  onText: white,
  sure: { backgroundColor: colors.danger, borderColor: colors.danger },
  dim: { opacity: 0.6 },
  follow: { position: 'absolute', bottom: 12, start: 12, flex: 0 },
  attribution: {
    ...type.body,
    fontSize: 12,
    position: 'absolute',
    bottom: 12,
    end: 12,
    paddingHorizontal: 6,
    backgroundColor: '#FFFFFFCC',
  },
});
