import {
  Camera,
  GeoJSONSource,
  Layer,
  LocationManager,
  Map,
  useCurrentPosition,
  UserLocation,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import {
  formatNumberFa,
  packCategories,
  packIndexReadable,
  packPlaces,
  searchPack,
  type PackHit,
  type PackPlace,
  type PlaceCategory,
} from '@ride/shared';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, usePacks } from '../AppContext';
import { MAP_ATTRIBUTION, mapStyle } from '../map/style';
import type { InstalledPack } from '../packs/disk';
import { activePack } from '../packs/store';
import { colors, fonts, touch, type } from '../theme';
import { BigButton, Screen } from '../ui';

const SETTLEMENT_FA = { city: 'شهر', town: 'شهر', village: 'روستا', hamlet: 'آبادی' } as const;
const FUEL_FA: Record<string, string> = {
  regular: 'معمولی',
  super: 'سوپر',
  cng: 'گاز (CNG)',
  diesel: 'گازوئیل',
};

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
  const [located, setLocated] = useState(false);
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

  const style = useMemo(() => mapStyle(`${path}/tiles.pmtiles`), [path]);
  const pois = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: (index?.places ?? [])
        .filter((p) => !hidden.has(p.category))
        .map((p) => ({
          type: 'Feature' as const,
          id: p.id,
          geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
          properties: { id: p.id, name: p.name, category: p.category, premium: p.premium },
        })),
    }),
    [index, hidden],
  );

  const choose = (hit: PackHit) => {
    setSearching(false);
    setFollow(false);
    setSelected(hit);
    camera.current?.flyTo({ center: [hit.lon, hit.lat], zoom: 14, duration: 800 });
  };

  const locate = async () => {
    if (!located && !(await LocationManager.requestPermissions())) {
      setNotice('برای دیدن جای خودت، اجازه‌ی دسترسی به موقعیت را در تنظیمات گوشی بده.');
      return;
    }
    setNotice(null);
    setLocated(true);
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
          ref={camera}
          initialViewState={{ bounds: [west, south, east, north] }}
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
            if (place)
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
            paint={{
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 4, 14, 10],
              'circle-color': [
                'match',
                ['get', 'category'],
                'fuel',
                '#15803D',
                'hospital',
                '#B91C1C',
                '#1D4ED8',
              ],
              'circle-stroke-color': ['case', ['get', 'premium'], '#F59E0B', '#FFFFFF'],
              'circle-stroke-width': 2,
            }}
          />
          <Layer
            id="poi-names"
            type="symbol"
            minzoom={11}
            layout={{
              'text-field': ['get', 'name'],
              'text-font': ['Vazirmatn-Regular'],
              'text-size': 15,
              'text-anchor': 'top',
              'text-offset': [0, 0.8],
              'text-optional': true,
            }}
            paint={{ 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 }}
          />
        </GeoJSONSource>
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
        <View style={styles.row}>
          <MapButton
            label={follow ? 'دنبالم می‌آید' : 'موقعیت من'}
            onPress={() => (follow ? setFollow(false) : void locate())}
            testID="locate"
          />
          {located && <Speed />}
        </View>
        {selected && <PlaceCard hit={selected} index={index} onClose={() => setSelected(null)} />}
        <Text style={styles.attribution}>{MAP_ATTRIBUTION}</Text>
      </View>

      {searching && db && (
        <Search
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
  const place = hit.kind === 'place' ? hit.place : null;
  const phone = place?.phone;
  return (
    <View style={styles.card} testID="place-card">
      <Text style={type.title}>{hit.name}</Text>
      <Text style={[type.body, styles.muted]}>
        {kindFa(hit, index?.categories)}
        {place?.premium ? ' · پیشنهاد ویژه' : ''}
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
      {phone && (
        <BigButton
          label="تماس"
          onPress={() => void Linking.openURL(`tel:${phone}`)}
          testID="call-place"
        />
      )}
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-card" />
    </View>
  );
}

/** «شهر», «پمپ‌بنزین»…: what a result is, since a town and an attraction can share a name */
const kindFa = (hit: PackHit, categories: PlaceCategory[] = []) =>
  hit.kind === 'settlement'
    ? SETTLEMENT_FA[hit.settlement]
    : (categories.find((c) => c.key === hit.place.category)?.nameFa ?? '');

function Search({
  initialQuery = '',
  categories,
  search,
  onPick,
  onClose,
}: {
  initialQuery?: string;
  categories?: PlaceCategory[];
  search: (q: string) => Promise<PackHit[]>;
  onPick: (h: PackHit) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<{ query: string; hits: PackHit[] } | null>(null);
  const latest = useRef(initialQuery);

  const run = (q: string) =>
    void search(q)
      .catch(() => [])
      .then((hits) => {
        if (latest.current === q) setResult({ query: q, hits }); // drop answers to older letters
      });
  const onType = (q: string) => {
    setQuery(q);
    latest.current = q;
    run(q);
  };
  const runInitial = useRef(() => initialQuery && run(initialQuery));
  useEffect(() => void runInitial.current(), []);

  return (
    <View style={styles.search} testID="search-panel">
      <TextInput
        autoFocus
        value={query}
        onChangeText={onType}
        placeholder="شهر، روستا، پمپ‌بنزین…"
        placeholderTextColor={colors.muted}
        accessibilityLabel="جست‌وجو در نقشه"
        testID="search-input"
        style={styles.input}
      />
      <FlatList
        style={styles.root}
        keyboardShouldPersistTaps="handled"
        data={result?.hits ?? []}
        keyExtractor={(h) => h.id}
        ListEmptyComponent={
          result && result.query.trim() ? (
            <Text style={[type.body, styles.muted]}>در این نقشه پیدا نشد.</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onPick(item)}
            style={styles.result}
            testID={`hit-${item.id}`}
          >
            <Text style={type.title}>{item.name}</Text>
            <Text style={[type.body, styles.muted]}>{kindFa(item, categories)}</Text>
          </Pressable>
        )}
      />
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-search" />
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
  search: {
    ...StyleSheet.absoluteFill,
    paddingTop: 48,
    padding: 12,
    gap: 12,
    backgroundColor: colors.bg,
  },
  input: {
    ...type.title,
    minHeight: touch.primary,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    textAlign: 'right',
  },
  result: {
    minHeight: touch.primary,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
