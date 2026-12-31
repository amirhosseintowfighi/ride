import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { mapColours, type MapTheme } from '@ride/ui';
import type { ComponentProps } from 'react';

const round = { 'line-cap': 'round', 'line-join': 'round' } as const;

/** A route with its edge; twice as wide while riding, for a glance. */
export function RouteLine({
  data,
  theme,
  riding = false,
  testID,
}: {
  data: ComponentProps<typeof GeoJSONSource>['data'];
  theme: MapTheme;
  riding?: boolean;
  testID: string;
}) {
  const { route, routeEdge } = mapColours[theme];
  return (
    <GeoJSONSource id="route" data={data} testID={testID}>
      <Layer
        id="route-casing"
        type="line"
        layout={round}
        paint={{ 'line-color': routeEdge, 'line-width': riding ? 16 : 9 }}
      />
      <Layer
        id="route-line"
        type="line"
        layout={round}
        paint={{ 'line-color': route, 'line-width': riding ? 10 : 5 }}
      />
    </GeoJSONSource>
  );
}
