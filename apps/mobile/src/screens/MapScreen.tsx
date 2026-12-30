import {
  Camera,
  GeoJSONSource,
  Images,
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
import { mapColours, mark, placeColour, placeImage, SYMBOL_ZOOM } from '@ride/ui';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useEffectEvent } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';
import { SponsoredMark } from '../ads/SponsoredMark';
import { useSponsors } from '../ads/sponsors';
import { getAppDeps, usePacks } from '../AppContext';
import { useMapTheme } from '../design/theme';
import { HazardCard, HazardLayer, useHazards } from '../hazards/MapHazards';
import { firstFix } from '../nav/firstFix';
import { MAP_IMAGES } from '../map/images';
import { MAP_ATTRIBUTION, mapStyle } from '../map/style';
import type { InstalledPack } from '../packs/disk';
import { activePack } from '../packs/store';
import { colors, fonts, touch, type } from '../theme';
import { BigButton, Screen } from '../ui';
import { kindFa, PlaceSearch } from './PlaceSearch';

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
        <Text style={type.body}>
          هنوز نقشه‌ای روی گوشی نداری. قبل از راه افتادن، نقشه‌ی مسیرت را دانلود کن تا بدون آنتن هم
          کار کند.
        </Text>
        <BigButton label="دانلود نقشه" onPress={() => router.push('/packs')} testID="open-packs" />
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
  const c = mapColours[theme];
  const style = useMemo(() => mapStyle(`${path}/tiles.pmtiles`, theme), [path, theme]);
  const pois = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: (index?.places ?? [])
        .filter((p) => !hidden.has(p.category))
        .map((p) => ({
          type: 'Feature' as const,
          id: p.id,
          geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
          properties: { id: p.id, name: p.name, category: p.category, verified: p.verified },
        })),
    }),
    [index, hidden],
  );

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
    <View style={styles.root} testID="map-screen">
      <Map
        style={styles.root}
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
        <Images images={MAP_IMAGES} />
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
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 11, 5],
              'circle-color': placeColour,
              'circle-stroke-color': mark.disc,
              'circle-stroke-width': 2,
            }}
          />
          <Layer
            id="poi-symbols"
            type="symbol"
            minzoom={SYMBOL_ZOOM}
            layout={{
              'icon-image': placeImage,
              // every place stays in sight, and none of them drives away the name of a town
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
          />
          <Layer
            id="poi-verified"
            type="symbol"
            minzoom={SYMBOL_ZOOM}
            filter={['get', 'verified']}
            layout={{
              'icon-image': 'verified',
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
            paint={{ 'text-color': c.name, 'text-halo-color': c.halo, 'text-halo-width': 1.5 }}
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

      <View style={styles.top} pointerEvents="box-none">
        <View style={styles.row}>
          <MapButton label="بازگشت" onPress={() => router.back()} testID="map-back" />
          <MapButton
            label="جست‌وجو"
            onPress={() => setSearching(true)}
            testID="open-search"
            disabled={!index}
          />
          <MapButton label="نقشه‌ها" onPress={() => router.push('/packs')} testID="map-packs" />
        </View>
        {index && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}
          >
            {index.categories.map((c) => {
              const on = !hidden.has(c.key);
              return (
                <Pressable
                  key={c.key}
                  testID={`filter-${c.key}`}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={c.nameFa}
                  onPress={() =>
                    setHidden((h) => {
                      const next = new Set(h);
                      if (on) next.add(c.key);
                      else next.delete(c.key);
                      return next;
                    })
                  }
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[type.body, on && styles.chipOnText]}>{c.nameFa}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        {notice && (
          <Text style={styles.notice} accessibilityRole="alert">
            {notice}
          </Text>
        )}
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        {located && <Speed />}
        <View style={styles.row}>
          <MapButton
            label={follow ? 'دنبالم می‌آید' : 'موقعیت من'}
            onPress={() => (follow ? setFollow(false) : void locate())}
            testID="locate"
          />
          <MapButton
            label="گزارش خطر"
            onPress={() => router.push('/hazard')}
            testID="report-hazard"
          />
        </View>
        {selected && <PlaceCard hit={selected} index={index} onClose={() => setSelected(null)} />}
        {hazard && <HazardCard key={hazard.id} hazard={hazard} onClose={() => setHazardId(null)} />}
        <Text style={styles.attribution}>{MAP_ATTRIBUTION}</Text>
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

function MapButton({
  label,
  onPress,
  testID,
  disabled,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dim]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function Speed() {
  const speed = useCurrentPosition()?.coords.speed;
  return (
    <View style={styles.speed} testID="speed">
      <Text style={type.huge}>
        {speed === null || speed === undefined ? '—' : formatNumberFa(Math.round(speed * 3.6))}
      </Text>
      <Text style={type.body}>کیلومتر در ساعت</Text>
    </View>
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
    <View style={styles.card} testID="place-card">
      <Text style={type.title}>{hit.name}</Text>
      {sponsored && <SponsoredMark label={sponsored} />}
      <Text style={[type.body, styles.muted]}>
        {kindFa(hit, index?.categories)}
        {place ? (place.verified ? ' · تأییدشده' : ' · تأییدنشده') : ''}
      </Text>
      {place?.category === 'fuel' && (
        <Text style={type.body}>
          {place.fuelTypes.length
            ? `سوخت: ${place.fuelTypes.map((f) => FUEL_FA[f] ?? f).join('، ')}`
            : 'نوع سوخت معلوم نیست.'}
        </Text>
      )}
      {place?.openingHours && <Text style={type.body}>ساعت کار: {place.openingHours}</Text>}
      {place && (
        <BigButton
          label="امتیاز و نظرها"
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
          onPress={() => {
            if (paidId) called(paidId);
            void Linking.openURL(`tel:${phone}`);
          }}
          testID="call-place"
        />
      )}
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-card" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  muted: { color: colors.muted },
  dim: { opacity: 0.6 },
  top: { position: 'absolute', top: 48, start: 0, end: 0, gap: 8 },
  bottom: { position: 'absolute', bottom: 16, start: 0, end: 0, gap: 8 },
  row: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, alignItems: 'center' },
  button: {
    minHeight: touch.min,
    minWidth: touch.min,
    borderRadius: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderColor: colors.border,
  },
  buttonText: { ...type.body, fontFamily: fonts.bold, fontSize: 20 },
  chip: {
    minHeight: touch.min,
    borderRadius: 32,
    paddingHorizontal: 20,
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipOnText: { color: colors.primaryText },
  notice: {
    ...type.body,
    marginHorizontal: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
  },
  speed: {
    alignSelf: 'flex-start',
    marginHorizontal: 12,
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 16,
    backgroundColor: colors.bg,
  },
  card: {
    marginHorizontal: 12,
    padding: 16,
    gap: 8,
    borderRadius: 16,
    backgroundColor: colors.bg,
  },
  attribution: {
    ...type.body,
    fontSize: 12,
    alignSelf: 'flex-start',
    marginHorizontal: 12,
    paddingHorizontal: 6,
    backgroundColor: '#FFFFFFCC',
  },
});
