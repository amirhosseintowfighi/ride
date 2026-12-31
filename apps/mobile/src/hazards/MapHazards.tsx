import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { HAZARDS_FA, type Hazard } from '@ride/shared';
import { hazardSymbol, mapColours } from '@ride/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useMapTheme } from '../map/theme';
import { useSession } from '../session/session';
import { agoFa, peopleFa } from '../trips/format';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Row } from '../ui';
import { HazardIcon } from './HazardIcon';
import { firstFix } from '../nav/firstFix';

const REFRESH_MS = 60_000;
/** the API answers for at most this many degrees a side; some provinces are wider */
const MAX_SPAN = 5;
const NONE: Hazard[] = [];

export function splitBbox([w, s, e, n]: readonly [number, number, number, number]) {
  const cols = Math.ceil((e - w) / MAX_SPAN) || 1;
  const rows = Math.ceil((n - s) / MAX_SPAN) || 1;
  const [dx, dy] = [(e - w) / cols, (n - s) / rows];
  return Array.from({ length: cols * rows }, (_, i) => {
    const [x, y] = [w + (i % cols) * dx, s + Math.floor(i / cols) * dy];
    return [x, y, x + dx, y + dy] as const;
  });
}

/** What riders reported in this area. Offline: what was known when the connection was lost. */
export function useHazards(bbox: readonly [number, number, number, number]): Hazard[] {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const q = useQuery({
    queryKey: ['hazards', ...bbox],
    queryFn: async () => {
      const all = (await Promise.all(splitBbox(bbox).map((b) => api.hazards(b)))).flat();
      return [...new Map(all.map((h) => [h.id, h])).values()]; // one on a border comes twice
    },
    enabled: online,
    refetchInterval: REFRESH_MS,
  });
  return q.data ?? NONE;
}

export function HazardLayer({
  hazards,
  onPress,
}: {
  hazards: readonly Pick<Hazard, 'id' | 'type' | 'lat' | 'lon'>[];
  onPress: (id: string) => void;
}) {
  const m = mapColours[useMapTheme()];
  const data = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: hazards.map((h) => ({
        type: 'Feature' as const,
        id: h.id,
        geometry: { type: 'Point' as const, coordinates: [h.lon, h.lat] },
        properties: { id: h.id, name: HAZARDS_FA[h.type], symbol: hazardSymbol(h.type) },
      })),
    }),
    [hazards],
  );
  return (
    <GeoJSONSource
      id="hazards"
      testID="hazards"
      data={data}
      onPress={(e) => {
        const id = e.nativeEvent.features[0]?.properties?.id;
        if (typeof id === 'string') onPress(id);
      }}
    >
      <Layer
        id="hazard-signs"
        type="symbol"
        layout={{
          'icon-image': ['get', 'symbol'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 1.1],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        }}
      />
      <Layer
        id="hazard-names"
        type="symbol"
        minzoom={9}
        layout={{
          'text-field': ['get', 'name'],
          'text-font': ['Vazirmatn-Regular'],
          'text-size': 16,
          'text-anchor': 'top',
          'text-offset': [0, 1.2],
        }}
        paint={{ 'text-color': m.names, 'text-halo-color': m.halo, 'text-halo-width': 2 }}
      />
    </GeoJSONSource>
  );
}

export function HazardCard({ hazard: h, onClose }: { hazard: Hazard; onClose: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { positions, voiceNotes, baseUrl } = getAppDeps();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };
  const refresh = () => qc.invalidateQueries({ queryKey: ['hazards'] });
  const vote = (v: 1 | -1) =>
    act(async () => {
      const at = await firstFix(positions);
      if (!at) return setError('جایت پیدا نشد. رأی فقط از نزدیک همان خطر حساب می‌شود.');
      const after = await api.voteHazard(h.id, v, { lat: at.lat, lon: at.lon });
      qc.setQueriesData<Hazard[]>({ queryKey: ['hazards'] }, (all) =>
        all?.map((x) => (x.id === h.id ? after : x)),
      );
      if (Date.parse(after.expiresAt) <= Date.now()) {
        void refresh();
        onClose();
      }
    });
  const play = () => {
    if (playing) return stop.current?.();
    setPlaying(true);
    stop.current = voiceNotes.play(baseUrl + h.audioUrl, () => setPlaying(false));
  };

  return (
    <View style={styles.card} testID="hazard-card">
      <Row>
        <HazardIcon type={h.type} size={40} />
        <Text style={type.title}>{HAZARDS_FA[h.type]}</Text>
      </Row>
      <Text style={[type.body, styles.muted]}>
        {agoFa(h.reportedAt)}
        {h.confirms > 0 ? ` · ${peopleFa(h.confirms)} گفته‌اند هنوز هست` : ''}
      </Text>
      <ErrorText>{error}</ErrorText>
      {h.audioUrl && (
        <BigButton
          label={playing ? 'قطع صدا' : 'شنیدن صدا'}
          variant="secondary"
          onPress={play}
          testID="hazard-play"
        />
      )}
      {h.mine ? (
        <BigButton
          label="برداشتن گزارش من"
          variant="secondary"
          disabled={busy}
          onPress={() =>
            void act(async () => {
              await api.deleteHazard(h.id);
              onClose();
              await refresh();
            })
          }
          testID="hazard-remove"
        />
      ) : (
        <Row>
          <View style={styles.half}>
            <BigButton
              label="هنوز هست"
              disabled={busy}
              onPress={() => void vote(1)}
              testID="hazard-still"
            />
          </View>
          <View style={styles.half}>
            <BigButton
              label="دیگر نیست"
              variant="secondary"
              disabled={busy}
              onPress={() => void vote(-1)}
              testID="hazard-gone"
            />
          </View>
        </Row>
      )}
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-hazard" />
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  half: { flex: 1 },
  card: {
    marginHorizontal: 12,
    padding: 16,
    gap: 8,
    borderRadius: 16,
    backgroundColor: colors.bg,
  },
});
