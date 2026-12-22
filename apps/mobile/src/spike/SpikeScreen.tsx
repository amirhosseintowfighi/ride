import { Camera, Map, type MapRef } from '@maplibre/maplibre-react-native';
import { ANDROID_FILES_PATH, open } from '@op-engineering/op-sqlite';
import { searchPack } from '@ride/shared';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { getAppDeps } from '../AppContext';
import { BigButton } from '../BigButton';
import { mapStyle } from '../map/style';
import { Sha256 } from '../packs/sha256';
import { colors, fonts, type } from '../theme';
import { fontCheck, mapCheck, rtlCheck, type Check } from './deviceChecks';
import { runFtsSpike } from './sqliteSpike';

/**
 * Device checks — see docs/manual-tests/M0.md. Not shipped UI. The Android emulator job in CI opens
 * rekab://spike?auto=1 and reads the RIDE_CHECK lines from logcat; auto=2 is the run after a restart.
 */
const PACK = process.env.EXPO_PUBLIC_SPIKE_PMTILES_PATH || `${ANDROID_FILES_PATH}/spike.pmtiles`;
const SAMPLE = 'رکاب Rekab ۱۲۳۴۵ WiMl';
const PERSIST_KEY = 'spike.persist';
const MAP_TIMEOUT_MS = 60_000;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function ftsCheck(): Promise<Check> {
  try {
    const hits = await runFtsSpike(open({ name: 'spike.db' }), 'كندوان'); // Arabic kaf/yeh on purpose
    return { name: 'fts', ok: hits.length > 0, detail: hits.join('،') || 'no hits' };
  } catch (e) {
    return { name: 'fts', ok: false, detail: message(e) };
  }
}

/** The shipped code end to end: list, ranged download, sha256, install, then search with op-sqlite. */
async function packCheck(): Promise<Check> {
  const { api, packs, openIndex } = getAppDeps();
  try {
    const [pack] = await api.packs();
    if (!pack) return { name: 'pack', ok: false, detail: 'the server lists no pack' };
    const started = Date.now();
    packs.getState().remove(pack.regionKey);
    await packs.getState().download(pack);
    const ms = Date.now() - started;
    const { installed, jobs } = packs.getState();
    const done = installed.find((i) => i.pack.version === pack.version);
    if (!done) {
      const why = jobs[pack.regionKey]?.error ?? 'not installed';
      return { name: 'pack', ok: false, detail: why };
    }
    const index = openIndex(done.path);
    try {
      const hits = await searchPack(index.run, 'قزوين'); // Arabic yeh on purpose
      return {
        name: 'pack',
        ok: hits.length > 0,
        detail: `bytes=${pack.bytes} in=${ms}ms found=${hits.map((h) => h.name).join('،')}`,
      };
    } finally {
      index.close();
    }
  } catch (e) {
    return { name: 'pack', ok: false, detail: message(e) };
  }
}

/** The sha256 is plain JS: how long would a phone need per megabyte? */
function hashSpeed(): Check {
  const data = new Uint8Array(1024 * 1024).fill(7);
  const started = Date.now();
  new Sha256().update(data).hex();
  return { name: 'sha256', ok: true, detail: `${Date.now() - started}ms per MB` };
}

/** After a restart: the SecureStore value and the SQLite rows of the first run are still there. */
async function persistCheck(): Promise<Check> {
  try {
    const secret = await SecureStore.getItemAsync(PERSIST_KEY);
    const rows = await open({ name: 'spike.db' }).execute('SELECT count(*) AS n FROM spike_places');
    const n = Number(rows.rows[0]?.n);
    return { name: 'persist', ok: secret === 'ok' && n > 0, detail: `secure=${secret} rows=${n}` };
  } catch (e) {
    return { name: 'persist', ok: false, detail: message(e) };
  }
}

export function SpikeScreen({ onBack, auto }: { onBack: () => void; auto?: string }) {
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const map = useRef<MapRef>(null);
  const x = useRef<{ first?: number; second?: number }>({});
  const width = useRef<{ vazir?: number; unknown?: number }>({});

  const report = useCallback((c: Check) => {
    console.warn(`RIDE_CHECK ${c.name} ${c.ok ? 'ok' : 'FAIL'} ${c.detail}`);
    setChecks((all) => ({ ...all, [c.name]: c }));
  }, []);

  const onRow = (key: 'first' | 'second') => (e: LayoutChangeEvent) => {
    x.current[key] = e.nativeEvent.layout.x;
    const { first, second } = x.current;
    if (first !== undefined && second !== undefined)
      report(rtlCheck(I18nManager.isRTL, first, second));
  };
  const onSample = (key: 'vazir' | 'unknown') => (e: LayoutChangeEvent) => {
    width.current[key] = e.nativeEvent.layout.width;
    const { vazir, unknown } = width.current;
    if (vazir !== undefined && unknown !== undefined) report(fontCheck(vazir, unknown));
  };

  useEffect(() => {
    if (!auto) return;
    void (async () => {
      if (auto === '2') report(await persistCheck());
      report(await ftsCheck());
      report(await packCheck());
      report(hashSpeed());
      await SecureStore.setItemAsync(PERSIST_KEY, 'ok');
    })();
  }, [auto, report]);

  // the map has no "labels are on screen" event, so poll what is actually rendered
  useEffect(() => {
    const started = Date.now();
    let last: Check = mapCheck([], 0);
    let reported = false; // a slow query can still be running when the next poll starts
    const timer = setInterval(() => {
      void (async () => {
        try {
          const labels = await map.current?.queryRenderedFeatures({ layers: ['places'] });
          const roads = await map.current?.queryRenderedFeatures({
            layers: ['roads-major', 'roads-highway'],
          });
          last = mapCheck(
            (labels ?? []).map((f) =>
              String(f.properties?.['name:fa'] ?? f.properties?.name ?? ''),
            ),
            roads?.length ?? 0,
          );
        } catch (e) {
          last = { name: 'map', ok: false, detail: message(e) };
        }
        if (!reported && (last.ok || Date.now() - started > MAP_TIMEOUT_MS)) {
          reported = true;
          clearInterval(timer);
          report({ ...last, detail: `${last.detail} after=${Date.now() - started}ms` });
        }
      })();
    }, 1000);
    return () => clearInterval(timer);
  }, [report]);

  return (
    <View style={styles.root}>
      <Map
        ref={map}
        mapStyle={mapStyle(PACK)}
        style={styles.map}
        onDidFailLoadingMap={() => console.warn('RIDE_CHECK map-load-failed')}
      >
        <Camera initialViewState={{ center: [50.05, 36.22], zoom: 9.5 }} />
      </Map>
      <View style={styles.panel}>
        <View style={styles.row}>
          <Text style={type.body} onLayout={onRow('first')}>
            اول
          </Text>
          <Text style={type.body} onLayout={onRow('second')}>
            دوم
          </Text>
        </View>
        <Text style={[styles.sample, { fontFamily: fonts.bold }]} onLayout={onSample('vazir')}>
          {SAMPLE}
        </Text>
        <Text
          style={[styles.sample, { fontFamily: 'NoSuchFamily' }]}
          onLayout={onSample('unknown')}
        >
          {SAMPLE}
        </Text>
        {Object.values(checks).map((c) => (
          <Text key={c.name} style={type.body} testID={`check-${c.name}`}>
            {`${c.ok ? '✓' : '✗'} ${c.name}: ${c.detail}`}
          </Text>
        ))}
        <BigButton
          label="آزمون جست‌وجو"
          onPress={() => void ftsCheck().then(report)}
          testID="spike-fts"
        />
        <BigButton label="بازگشت" variant="secondary" onPress={onBack} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  map: { flex: 1 },
  panel: { padding: 16, gap: 8 },
  row: { flexDirection: 'row', gap: 24 },
  sample: { fontSize: 24, alignSelf: 'flex-start', color: colors.text },
});
