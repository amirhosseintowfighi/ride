import { Map, VectorSource, Layer, type StyleSpecification } from '@maplibre/maplibre-react-native';
import { open } from '@op-engineering/op-sqlite';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BigButton } from '../BigButton';
import { colors, type } from '../theme';
import { runFtsSpike } from './sqliteSpike';

/**
 * M0 device spikes — see docs/manual-tests/M0.md. Not shipped UI.
 * (a) MapLibre Native renders a PMTiles vector source with Persian labels.
 * (b) op-sqlite FTS5 works and Persian-normalised search matches Arabic-letter input.
 */
const PMTILES_URL = process.env.EXPO_PUBLIC_SPIKE_PMTILES_URL ?? '';
const GLYPHS_URL = process.env.EXPO_PUBLIC_SPIKE_GLYPHS_URL ?? '';

function spikeStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: {},
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f4f1ea' } }],
  };
}

export function SpikeScreen({ onBack }: { onBack: () => void }) {
  const [ftsResult, setFtsResult] = useState<string>('—');

  const runFts = async () => {
    try {
      const db = open({ name: 'spike.db' });
      const hits = await runFtsSpike(db, 'كندوان'); // Arabic kaf/yeh on purpose
      setFtsResult(hits.length ? `✓ ${hits.join('، ')}` : '✗ نتیجه‌ای نبود');
    } catch (e) {
      setFtsResult(`✗ ${(e as Error).message}`);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.map}>
        {PMTILES_URL ? (
          <Map mapStyle={spikeStyle()} style={StyleSheet.absoluteFill}>
            <VectorSource id="basemap" url={`pmtiles://${PMTILES_URL}`}>
              <Layer
                type="line"
                id="roads"
                source-layer="roads"
                paint={{ 'line-color': '#7c6f64', 'line-width': 1.5 }}
              />
              <Layer
                type="symbol"
                id="places"
                source-layer="places"
                layout={{
                  'text-field': ['coalesce', ['get', 'name:fa'], ['get', 'name']],
                  'text-font': ['Noto Sans Regular'],
                  'text-size': 16,
                }}
              />
            </VectorSource>
          </Map>
        ) : (
          <Text style={[type.body, styles.pad]}>
            EXPO_PUBLIC_SPIKE_PMTILES_URL تنظیم نشده. راهنما: docs/manual-tests/M0.md
          </Text>
        )}
      </View>
      <View style={styles.panel}>
        <Text style={type.body}>FTS5: {ftsResult}</Text>
        <BigButton label="آزمون جست‌وجو" onPress={runFts} testID="spike-fts" />
        <BigButton label="بازگشت" variant="secondary" onPress={onBack} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  map: { flex: 1 },
  pad: { padding: 16 },
  panel: { padding: 16, gap: 12 },
});
