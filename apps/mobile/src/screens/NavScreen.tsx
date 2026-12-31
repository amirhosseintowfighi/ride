import { isPreview } from '../preview/server';
import { Camera, Map, UserLocation } from '@maplibre/maplibre-react-native';
import { sentence } from '@ride/nav';
import { radius, space, target, type IconName } from '@ride/ui';
import { formatTehranTime, t, type SavedTrip } from '@ride/shared';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { getAppDeps, useApi, usePacks } from '../AppContext';
import { RouteLine } from '../map/RouteLine';
import { Attribution } from '../map/Attribution';
import { mapStyle } from '../map/style';
import { createNavigator, type Navigator, type NavigatorState } from '../nav/navigator';
import { TurnArrow } from '../nav/TurnArrow';
import { activePack } from '../packs/store';
import { useSession } from '../session/session';
import { Icon } from '../design/art';
import { Glass } from '../design/Glass';
import { themed, ThemeProvider, Txt, useTheme } from '../design/theme';
import { durationFa, nearFa } from '../trips/format';
import { BigButton, Note, Screen } from '../ui';

/** Turn-by-turn along a trip that is on the phone. Dark by day too. */
export function NavScreen(props: { id: string }) {
  return (
    <ThemeProvider name="ride">
      <Nav {...props} />
    </ThemeProvider>
  );
}

function Nav({ id }: { id: string }) {
  const router = useRouter();
  const [trip] = useState(() => getAppDeps().trips.get(id));
  if (!trip) {
    return (
      <Screen title="مسیریابی" testID="nav-missing">
        <Txt>این سفر روی گوشی نیست. اول با اینترنت بازش کن.</Txt>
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
  const s = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const navigator = useNavigator(trip);
  const state = useStore(navigator.store);
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/trips/${trip.id}`));

  if (state.allowed === false) {
    return (
      <Screen title="مسیریابی" testID="nav-denied">
        <Txt>
          بدون موقعیت دقیق گوشی نمی‌شود راه را نشان داد. در تنظیمات، موقعیت «دقیق» را برای رکاب باز
          کن.
        </Txt>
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
  const { nav } = state;
  return (
    <View style={s.root} testID="nav-screen">
      <View style={[s.top, { paddingTop: insets.top + 8 }, s[look(state)]]}>
        <Panel state={state} />
      </View>
      <Strips state={state} />
      <NavMap geometry={state.geometry} located={nav.shown !== null}>
        {nav.phase !== 'arrived' && <Remaining state={state} />}
      </NavMap>
      <View style={s.bottom}>
        {nav.phase === 'arrived' ? (
          <BigButton label="تمام" onPress={leave} testID="nav-done" />
        ) : (
          <View style={s.row}>
            <MuteButton state={state} onPress={() => navigator.mute(!state.muted)} />
            <HudButton
              icon="warning"
              text="خطر"
              label="گزارش خطر"
              onPress={() => router.push('/hazard')}
              testID="report-hazard"
            />
            <EndButton onEnd={leave} />
          </View>
        )}
      </View>
    </View>
  );
}

const look = ({ nav }: NavigatorState) =>
  nav.phase === 'off_route' || nav.phase === 'rerouting'
    ? 'lost'
    : nav.phase === 'arrived'
      ? 'arrived'
      : 'going';

/** One thing at a time, readable at a glance: what to do, and how far. */
function Panel({ state }: { state: NavigatorState }) {
  const s = useStyles();
  const { c } = useTheme();
  const { nav } = state;
  const { phase, next, then, back } = nav;
  if (phase === 'arrived')
    return (
      <Line arrow={<TurnArrow arrow="arrive" size={ARROW} color={c.dangerInk} />}>
        <Txt
          as="rideHuge"
          tone="dangerInk"
          numberOfLines={1}
          adjustsFontSizeToFit
          testID="nav-action"
        >
          به مقصد رسیدی
        </Txt>
      </Line>
    );
  if (phase === 'off_route' || phase === 'rerouting')
    return (
      <>
        <Line
          arrow={
            back && back.turnDeg !== null ? (
              <TurnArrow arrow="straight" size={ARROW} color={c.dangerInk} rotate={back.turnDeg} />
            ) : null
          }
        >
          <Txt
            as="rideHuge"
            tone="dangerInk"
            numberOfLines={1}
            adjustsFontSizeToFit
            testID="nav-distance"
          >
            {back ? nearFa(back.distanceM) : ''}
          </Txt>
          <Txt as="rideTitle" tone="dangerInk" testID="nav-action">
            تا مسیر
          </Txt>
        </Line>
        {phase === 'rerouting' && (
          <Txt as="rideTitle" tone="dangerInk" testID="nav-rerouting">
            مسیر جدید حساب می‌شود…
          </Txt>
        )}
        {nav.offline && (
          <>
            <Txt as="rideTitle" tone="dangerInk" testID="nav-offline">
              {t('nav.offlineRerouteUnavailable')}
            </Txt>
            <Txt tone="dangerInk" testID="nav-queued">
              {t('nav.rerouteQueued')}
            </Txt>
          </>
        )}
      </>
    );
  if (phase === 'locating')
    return (
      <Txt as="rideTitle" testID="nav-locating">
        دنبال موقعیت تو می‌گردیم…
      </Txt>
    );
  if (!next)
    return (
      <Line arrow={<TurnArrow arrow="straight" size={ARROW} color={c.accent} />}>
        <Txt as="rideTitle" testID="nav-action">
          مسیر را ادامه بده
        </Txt>
      </Line>
    );
  return (
    <>
      <Line arrow={<TurnArrow arrow={next.arrow} size={ARROW} color={c.accent} />}>
        <Txt as="rideHuge" numberOfLines={1} adjustsFontSizeToFit testID="nav-distance">
          {nearFa(next.inM)}
        </Txt>
        <Txt as="rideTitle" numberOfLines={2} testID="nav-action">
          {sentence(next.soon)}
        </Txt>
      </Line>
      {next.roadName && (
        <Txt numberOfLines={1} testID="nav-road">
          {next.roadName}
        </Txt>
      )}
      {then && (
        <View style={s.then} testID="nav-then">
          <Txt>و بعد</Txt>
          <TurnArrow arrow={then.arrow} size={36} color={c.ink} />
          <Txt>{sentence(then.soon)}</Txt>
        </View>
      )}
    </>
  );
}

const ARROW = 120;
function Line({ arrow, children }: { arrow: ReactNode; children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.line}>
      {arrow}
      <View style={s.flex}>{children}</View>
    </View>
  );
}

/** What the rider must know about the guide itself. */
function Strips({ state: { warnings, nav } }: { state: NavigatorState }) {
  const s = useStyles();
  return (
    <>
      {warnings.includes('mock_geometry') && (
        <Note style={s.strip} testID="nav-mock">
          {isPreview() && `${t('preview.mark')}\n`}
          مسیر نمایشی است، نه جاده‌ی واقعی. دنبالش نرو.
        </Note>
      )}
      {warnings.includes('motorway_unchecked') && (
        <Note style={s.strip} testID="nav-motorway">
          شاید این مسیر از آزادراه بگذرد. تابلوها را ببین.
        </Note>
      )}
      {nav.gpsLost && (
        <Note alert style={s.strip} testID="nav-gps-lost">
          موقعیت پیدا نیست. فاصله‌ها به‌روز نیست.
        </Note>
      )}
    </>
  );
}

function Remaining({ state: { nav } }: { state: NavigatorState }) {
  const s = useStyles();
  const arrival = new Date(Date.now() + nav.remainingS * 1000);
  return (
    <Glass over="map" style={s.remaining}>
      <Txt testID="nav-remaining">{nearFa(nav.remainingM)}</Txt>
      <Txt testID="nav-time">{durationFa(nav.remainingS)}</Txt>
      <Txt testID="nav-arrival">رسیدن {formatTehranTime(arrival)}</Txt>
    </Glass>
  );
}

function HudButton({
  icon,
  text,
  label,
  role = 'button',
  checked,
  disabled = false,
  kind,
  onPress,
  testID,
}: {
  icon: IconName;
  text: string;
  label?: string;
  role?: 'button' | 'switch';
  checked?: boolean;
  disabled?: boolean;
  kind?: 'on' | 'sure';
  onPress: () => void;
  testID: string;
}) {
  const s = useStyles();
  const { c } = useTheme();
  const tone = kind === 'on' ? 'accentInk' : kind === 'sure' ? 'dangerInk' : 'ink';
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityState={role === 'switch' ? { checked, disabled } : undefined}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.button, kind && s[kind], (pressed || disabled) && s.dim]}
    >
      <Icon name={icon} size={28} color={c[tone]} />
      <Txt tone={tone} style={s.buttonText}>
        {text}
      </Txt>
    </Pressable>
  );
}

function MuteButton({ state, onPress }: { state: NavigatorState; onPress: () => void }) {
  // no Persian voice on this phone: say so instead of offering a switch that does nothing
  const silent = state.voice === 'text';
  return (
    <HudButton
      icon={silent || state.muted ? 'muted' : 'sound'}
      text={silent ? 'فقط نوشته' : state.muted ? 'صدا قطع است' : 'قطع صدا'}
      label="صدای راهنما"
      role="switch"
      checked={!state.muted && !silent}
      disabled={silent}
      kind={state.muted ? 'on' : undefined}
      onPress={onPress}
      testID="nav-mute"
    />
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
    <HudButton
      icon="flag"
      text={asked ? 'تمام شود؟' : 'پایان'}
      kind={asked ? 'sure' : undefined}
      onPress={() => (asked ? onEnd() : setAsked(true))}
      testID="nav-end"
    />
  );
}

/**
 * `located`: a position has come in. Asked to follow before that, MapLibre logs an error; and a camera
 * that starts without following reports «not following», as if the rider had moved the map. So
 * following starts with a new camera.
 */
function NavMap({
  geometry,
  located,
  children,
}: {
  geometry: NavigatorState['geometry'];
  located: boolean;
  children: ReactNode;
}) {
  const s = useStyles();
  const store = usePacks();
  const installed = useStore(store, (s) => s.installed);
  const reload = useStore(store, (s) => s.reload);
  useEffect(reload, [reload]);
  const [follow, setFollow] = useState(true);
  const [lon, lat] = geometry[0]!;
  const pack = activePack({ installed, activeRegion: null }, { lon, lat });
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
    <View style={s.flex}>
      <Map style={s.flex} mapStyle={style} attribution={false} logo={false}>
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
        <RouteLine data={line} theme="dark" riding testID="nav-line" />
        {located && <UserLocation heading />}
      </Map>
      <View style={s.over} pointerEvents="box-none">
        <View style={s.row} pointerEvents="box-none">
          {!follow ? (
            <Pressable
              testID="nav-follow"
              accessibilityRole="button"
              onPress={() => setFollow(true)}
              style={[s.button, s.follow]}
            >
              <Icon name="locate" size={28} />
              <Txt>جای من</Txt>
            </Pressable>
          ) : (
            <View />
          )}
          {pack && <Attribution style={s.attribution} />}
        </View>
        {children}
      </View>
    </View>
  );
}

const useStyles = themed((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  top: { paddingHorizontal: space[3], paddingBottom: space[2], gap: space[0] },
  going: { backgroundColor: c.bg },
  lost: { backgroundColor: c.danger },
  arrived: { backgroundColor: c.success },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  then: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  strip: { borderWidth: 0, borderRadius: 0, paddingVertical: space[1] },
  over: { position: 'absolute', bottom: space[2], start: space[2], end: space[2], gap: space[1] },
  bottom: { padding: space[2], backgroundColor: c.bg },
  row: { flexDirection: 'row', gap: space[2], justifyContent: 'space-between' },
  remaining: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[2],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  button: {
    flex: 1,
    minHeight: target.ride,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: c.controlLine,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[1],
  },
  buttonText: { textAlign: 'center' },
  on: { backgroundColor: c.accent, borderColor: c.accent },
  sure: { backgroundColor: c.danger, borderColor: c.danger },
  dim: { opacity: 0.6 },
  follow: { flex: 0, flexDirection: 'row', gap: space[1], paddingHorizontal: space[3] },
  attribution: { alignSelf: 'flex-end' },
}));
