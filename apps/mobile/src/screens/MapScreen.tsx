import { PreviewMark } from '../preview/PreviewMark';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  useCurrentPosition,
  UserLocation,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import {
  formatNumberFa,
  FUEL_FA,
  packCategories,
  packIndexReadable,
  packPlaces,
  searchPack,
  type PackHit,
  type PackPlace,
  type PlaceCategory,
} from '@ride/shared';
import { icons, mapColours, placeSymbol, radius, space, target, type IconName } from '@ride/ui';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useEffectEvent } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import { SponsoredMark } from '../ads/SponsoredMark';
import { useSponsors } from '../ads/sponsors';
import { getAppDeps, usePacks } from '../AppContext';
import { HazardCard, HazardLayer, useHazards } from '../hazards/MapHazards';
import { firstFix } from '../nav/firstFix';
import { Attribution } from '../map/Attribution';
import { MapSheet } from '../map/MapSheet';
import { mapStyle } from '../map/style';
import { useMapTheme } from '../map/theme';
import type { InstalledPack } from '../packs/disk';
import { activePack } from '../packs/store';
import { Icon } from '../design/art';
import { Glass } from '../design/Glass';
import { themed, Txt, useTheme } from '../design/theme';
import { BigButton, EmptyState, Note, Screen } from '../ui';
import { kindFa, kindIcon, PlaceSearch } from './PlaceSearch';

/** from here on places are symbols with a name, further away dots */
const SYMBOL_ZOOM = 11;

/** `initialQuery` opens search straight away: rekab://map?q=ماسوله */
export function MapScreen({ initialQuery }: { initialQuery?: string }) {
  const router = useRouter();
  const store = usePacks();
  const installed = useStore(store, (s) => s.installed);
  const activeRegion = useStore(store, (s) => s.activeRegion);
  const reload = useStore(store, (s) => s.reload);
  useEffect(reload, [reload]);
  const pack = activePack({ installed, activeRegion });

  if (!pack) {
    return (
      <Screen title="نقشه" testID="map-empty">
        <EmptyState art="noPack">
          <Txt>
            هنوز نقشه‌ای روی گوشی نداری. قبل از راه افتادن، نقشه‌ی مسیرت را دانلود کن تا بدون آنتن
            هم کار کند.
          </Txt>
        </EmptyState>
        <BigButton
          label="دانلود نقشه"
          icon="download"
          onPress={() => router.push('/packs')}
          testID="open-packs"
        />
      </Screen>
    );
  }
  return <PackMap key={pack.path} installed={pack} initialQuery={initialQuery} />;
}

interface Index {
  categories: PlaceCategory[];
  places: PackPlace[];
}

function PackMap({
  installed: { pack, path },
  initialQuery,
}: {
  installed: InstalledPack;
  initialQuery?: string;
}) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const camera = useRef<CameraRef>(null);
  const [index, setIndex] = useState<Index | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<PackHit | null>(null);
  const [searching, setSearching] = useState(!!initialQuery);
  // Following starts with a new camera at a known position: MapLibre logs an error when it has to
  // follow somebody it has not found, and it keeps the zoom it had (see NavMap).
  const [start, setStart] = useState<{ center: [number, number]; t: number } | null>(null);
  const located = start !== null;
  const [follow, setFollow] = useState(false);

  const db = useMemo(() => {
    try {
      return getAppDeps().openIndex(path);
    } catch {
      return null;
    }
  }, [path]);
  useEffect(() => () => db?.close(), [db]);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        if (!db || !(await packIndexReadable(db.run))) throw new Error('unreadable');
        const [categories, places] = [await packCategories(db.run), await packPlaces(db.run)];
        if (live) setIndex({ categories, places });
      } catch {
        if (live)
          setNotice('جست‌وجو و مکان‌های این نقشه باز نشد. نقشه را حذف کن و دوباره دانلود کن.');
      }
    })();
    return () => {
      live = false;
    };
  }, [db]);

  const hazards = useHazards(pack.bbox);
  const [hazardId, setHazardId] = useState<string | null>(null);
  const hazard = hazards.find((h) => h.id === hazardId);

  const theme = useMapTheme();
  const m = mapColours[theme];
  const style = useMemo(() => mapStyle(`${path}/tiles.pmtiles`, theme), [path, theme]);
  const pois = useMemo(() => {
    const icons = Object.fromEntries((index?.categories ?? []).map((c) => [c.key, c.icon]));
    return {
      type: 'FeatureCollection' as const,
      features: (index?.places ?? [])
        .filter((p) => !hidden.has(p.category))
        .map((p) => ({
          type: 'Feature' as const,
          id: p.id,
          geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
          properties: {
            id: p.id,
            name: p.name,
            category: p.category,
            symbol: placeSymbol(icons[p.category], p.verified),
          },
        })),
    };
  }, [index, hidden]);

  const choose = (hit: PackHit) => {
    setSearching(false);
    setFollow(false);
    setSelected(hit);
    setHazardId(null);
    camera.current?.flyTo({ center: [hit.lon, hit.lat], zoom: 14, duration: 800 });
  };

  const locate = async () => {
    const { positions } = getAppDeps();
    if (!(await positions.allow()))
      return setNotice('برای دیدن جای خودت، اجازه‌ی دسترسی به موقعیت را در تنظیمات گوشی بده.');
    setNotice('دارم جایت را پیدا می‌کنم…');
    const at = await firstFix(positions);
    if (!at) return setNotice('جایت پیدا نشد. زیر آسمان باز دوباره امتحان کن.');
    setNotice(null);
    setStart({ center: [at.lon, at.lat], t: at.t });
    setFollow(true);
  };

  const [west, south, east, north] = pack.bbox;
  return (
    <View style={s.root} testID="map-screen">
      <Map
        style={s.root}
        mapStyle={style}
        attribution={false}
        logo={false}
        onDidFailLoadingMap={() => setNotice('فایل نقشه باز نشد. حذفش کن و دوباره دانلود کن.')}
      >
        <Camera
          key={start?.t ?? 'pack'}
          ref={camera}
          initialViewState={
            start ? { center: start.center, zoom: 14 } : { bounds: [west, south, east, north] }
          }
          minZoom={5}
          trackUserLocation={follow ? 'course' : undefined}
          onTrackUserLocationChange={(e) => {
            // the rider moved the map by hand
            if (!e.nativeEvent.trackUserLocation) setFollow(false);
          }}
        />
        <GeoJSONSource
          id="pois"
          data={pois}
          onPress={(e) => {
            const id = e.nativeEvent.features[0]?.properties?.id;
            const place = index?.places.find((p) => p.id === id);
            if (!place) return;
            setHazardId(null);
            setSelected({
              kind: 'place',
              id: place.id,
              name: place.name,
              lat: place.lat,
              lon: place.lon,
              place,
            });
          }}
        >
          <Layer
            id="poi-dots"
            type="circle"
            maxzoom={SYMBOL_ZOOM}
            paint={{
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 4, 11, 7],
              'circle-color': ['match', ['get', 'category'], 'hospital', m.dangerDot, m.dot],
              'circle-stroke-color': m.halo,
              'circle-stroke-width': 1.5,
            }}
          />
          <Layer
            id="poi-symbols"
            type="symbol"
            minzoom={SYMBOL_ZOOM}
            layout={{
              'icon-image': ['get', 'symbol'],
              'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 14, 1.1],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
          <Layer
            id="poi-names"
            type="symbol"
            minzoom={SYMBOL_ZOOM}
            layout={{
              'text-field': ['get', 'name'],
              'text-font': ['Vazirmatn-Regular'],
              'text-size': 15,
              'text-anchor': 'top',
              'text-offset': [0, 1.1],
              'text-optional': true,
            }}
            paint={{ 'text-color': m.names, 'text-halo-color': m.halo, 'text-halo-width': 1.5 }}
          />
        </GeoJSONSource>
        <HazardLayer
          hazards={hazards}
          onPress={(id) => {
            setSelected(null);
            setHazardId(id);
          }}
        />
        {located && <UserLocation accuracy heading />}
      </Map>

      <View style={[s.top, { top: insets.top + space[1] }]} pointerEvents="box-none">
        <Glass over="map" style={s.pill}>
          <PillButton label="بازگشت" icon="back" onPress={() => router.back()} testID="map-back" />
          <PillButton
            grow
            label="جست‌وجو"
            icon="search"
            onPress={() => setSearching(true)}
            testID="open-search"
            disabled={!index}
          />
          <PillButton
            label="نقشه‌ها"
            icon="download"
            onPress={() => router.push('/packs')}
            testID="map-packs"
          />
        </Glass>
        {index && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.row}
          >
            {index.categories.map((c) => {
              const on = !hidden.has(c.key);
              return (
                <FilterChip
                  key={c.key}
                  label={c.nameFa}
                  icon={c.icon}
                  on={on}
                  onPress={() =>
                    setHidden((h) => {
                      const next = new Set(h);
                      if (on) next.add(c.key);
                      else next.delete(c.key);
                      return next;
                    })
                  }
                  testID={`filter-${c.key}`}
                />
              );
            })}
          </ScrollView>
        )}
        {notice && (
          <Note alert style={s.notice}>
            {notice}
          </Note>
        )}
      </View>

      <View style={s.bottom} pointerEvents="box-none">
        {located && <Speed />}
        <View style={s.row}>
          <FloatingButton
            main
            icon="locate"
            label={follow ? 'دنبالم می‌آید' : 'موقعیت من'}
            onPress={() => (follow ? setFollow(false) : void locate())}
            testID="locate"
          />
          <FloatingButton
            icon="warning"
            label="گزارش خطر"
            onPress={() => router.push('/hazard')}
            testID="report-hazard"
          />
        </View>
        {selected && <PlaceCard hit={selected} index={index} onClose={() => setSelected(null)} />}
        {hazard && <HazardCard key={hazard.id} hazard={hazard} onClose={() => setHazardId(null)} />}
        <Attribution style={s.attribution} />
      </View>

      {searching && db && (
        <PlaceSearch
          initialQuery={initialQuery}
          categories={index?.categories}
          onPick={choose}
          onClose={() => setSearching(false)}
          search={(q) => searchPack(db.run, q)}
        />
      )}
    </View>
  );
}

interface MapButton {
  label: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}

/** a part of the glass pill at the top */
function PillButton({
  label,
  icon,
  onPress,
  testID,
  disabled,
  grow,
}: MapButton & { disabled?: boolean; grow?: boolean }) {
  const s = useStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.pillButton, grow && s.grow, (pressed || disabled) && s.dim]}
    >
      <Icon name={icon} />
      <Txt>{label}</Txt>
    </Pressable>
  );
}

function FloatingButton({ label, icon, onPress, testID, main }: MapButton & { main?: boolean }) {
  const s = useStyles();
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [s.button, main && s.main, pressed && s.dim]}
    >
      <Icon name={icon} color={main ? c.accentInk : c.ink} />
      <Txt tone={main ? 'accentInk' : 'ink'}>{label}</Txt>
    </Pressable>
  );
}

function FilterChip({
  label,
  icon,
  on,
  onPress,
  testID,
}: Omit<MapButton, 'icon'> & { icon: string; on: boolean }) {
  const s = useStyles();
  const { c } = useTheme();
  const inside = (
    <>
      {icon in icons && <Icon name={icon as IconName} size={20} color={on ? c.accentInk : c.ink} />}
      <Txt tone={on ? 'accentInk' : 'ink'}>{label}</Txt>
    </>
  );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={s.filter}
    >
      {on ? (
        <View style={[s.chip, s.main]}>{inside}</View>
      ) : (
        <Glass over="map" style={s.chip}>
          {inside}
        </Glass>
      )}
    </Pressable>
  );
}

function Speed() {
  const s = useStyles();
  const speed = useCurrentPosition()?.coords.speed;
  return (
    <Glass over="map" style={s.speed} testID="speed">
      <Txt as="rideHuge">
        {speed === null || speed === undefined ? '—' : formatNumberFa(Math.round(speed * 3.6))}
      </Txt>
      <Txt>کیلومتر در ساعت</Txt>
    </Glass>
  );
}

function PlaceCard({
  hit,
  index,
  onClose,
}: {
  hit: PackHit;
  index: Index | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const place = hit.kind === 'place' ? hit.place : null;
  const phone = place?.phone;
  const { labelOf, seen, called } = useSponsors();
  const sponsored = place && labelOf(place.id);
  const paidId = sponsored ? place.id : null;
  const opened = useEffectEvent((id: string) => seen('click', [id]));
  useEffect(() => {
    if (paidId) opened(paidId);
  }, [paidId]);
  return (
    <MapSheet icon={kindIcon(hit, index?.categories)} title={hit.name} testID="place-card">
      {sponsored && <SponsoredMark label={sponsored} />}
      {sponsored && <PreviewMark />}
      <Txt tone="muted">
        {kindFa(hit, index?.categories)}
        {place ? (place.verified ? ' · تأییدشده' : ' · تأییدنشده') : ''}
      </Txt>
      {place?.category === 'fuel' && (
        <Txt>
          {place.fuelTypes.length
            ? `سوخت: ${place.fuelTypes.map((f) => FUEL_FA[f] ?? f).join('، ')}`
            : 'نوع سوخت معلوم نیست.'}
        </Txt>
      )}
      {place?.openingHours && <Txt>ساعت کار: {place.openingHours}</Txt>}
      {place && (
        <BigButton
          label="امتیاز و نظرها"
          icon="star"
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/reviews/[kind]/[id]',
              params: { kind: 'places', id: place.id, name: hit.name },
            })
          }
          testID="open-reviews"
        />
      )}
      {phone && (
        <BigButton
          label="تماس"
          icon="phone"
          onPress={() => {
            if (paidId) called(paidId);
            void Linking.openURL(`tel:${phone}`);
          }}
          testID="call-place"
        />
      )}
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-card" />
    </MapSheet>
  );
}

const useStyles = themed((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  dim: { opacity: 0.6 },
  grow: { flex: 1 },
  top: { position: 'absolute', start: 0, end: 0, gap: space[1] },
  bottom: { position: 'absolute', bottom: space[2], start: 0, end: 0, gap: space[1] },
  row: {
    flexDirection: 'row',
    gap: space[1],
    paddingHorizontal: space[2],
    alignItems: 'center',
  },
  pill: { marginHorizontal: space[2], borderRadius: radius.sheet, flexDirection: 'row' },
  pillButton: {
    minHeight: target.app,
    minWidth: target.app,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    paddingHorizontal: space[2],
  },
  button: {
    minHeight: target.app,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderRadius: radius.sheet,
    borderWidth: 1,
    borderColor: c.controlLine,
    paddingHorizontal: space[3],
    backgroundColor: c.surface,
  },
  main: { backgroundColor: c.accent, borderColor: c.accent },
  filter: { minHeight: target.app, justifyContent: 'center' },
  /** the finger has 64 dp, the eye less: these lie over the map all the time */
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[0],
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: space[2],
  },
  notice: { marginHorizontal: space[2] },
  speed: {
    alignSelf: 'flex-start',
    marginHorizontal: space[2],
    alignItems: 'center',
    paddingHorizontal: space[3],
    paddingBottom: space[1],
  },
  attribution: { marginHorizontal: space[2] },
}));
