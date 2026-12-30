import { Camera, GeoJSONSource, Layer, Map } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';
import { usePacks } from '../AppContext';
import { useMapTheme } from '../design/theme';
import { MAP_ATTRIBUTION, mapStyle, routePaint } from '../map/style';
import { activePack } from '../packs/store';
import { colors, type } from '../theme';

/** Lines on the map of this phone, framed. Also without an installed map: then only the lines. */
export function RouteMap({ lines }: { lines: readonly [number, number][][] }) {
  const store = usePacks();
  const installed = useStore(store, (s) => s.installed);
  const reload = useStore(store, (s) => s.reload);
  useEffect(reload, [reload]);
  const first = lines[0]![0]!;
  const pack = activePack({ installed, activeRegion: null }, { lon: first[0], lat: first[1] });
  const theme = useMapTheme();
  const style = useMemo(
    () => mapStyle(pack ? `${pack.path}/tiles.pmtiles` : null, theme),
    [pack, theme],
  );
  const route = routePaint(theme);
  const line = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'MultiLineString' as const, coordinates: lines as [number, number][][] },
    }),
    [lines],
  );
  const bounds = useMemo(() => {
    let [w, s, e, n] = [180, 90, -180, -90];
    for (const [lon, lat] of lines.flat()) {
      w = Math.min(w, lon);
      s = Math.min(s, lat);
      e = Math.max(e, lon);
      n = Math.max(n, lat);
    }
    return [w, s, e, n] as [number, number, number, number];
  }, [lines]);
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
            paint={route.casing}
          />
          <Layer
            id="route-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={route.line}
          />
        </GeoJSONSource>
      </Map>
      {pack && <Text style={styles.attribution}>{MAP_ATTRIBUTION}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 260 },
  attribution: { ...type.body, fontSize: 12, color: colors.muted },
});
