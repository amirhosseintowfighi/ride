import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import { mapColours, type MapTheme } from '@ride/ui';

/** Glyphs generated from Vazirmatn and bundled in the app (assets/map/README.md): no glyph server. */
const GLYPHS = 'asset://map/glyphs/{fontstack}/{range}.pbf';

export const MAP_ATTRIBUTION = '© مشارکت‌کنندگان OpenStreetMap';

type LayerSpec = StyleSpecification['layers'][number];
const roads = (id: string, kinds: string[], color: string, width: [number, number]): LayerSpec => ({
  id,
  type: 'line',
  source: 'basemap',
  'source-layer': 'roads',
  filter: ['in', ['get', 'kind'], ['literal', kinds]],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': color,
    'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 7, width[0], 16, width[1]],
  },
});

/**
 * Our colours (`@ride/ui`) over the Protomaps v4 schema. `pmtilesPath` is an absolute path on the
 * device; null = no pack downloaded, an empty map that can still show a route.
 */
export function mapStyle(pmtilesPath: string | null, theme: MapTheme): StyleSpecification {
  const m = mapColours[theme];
  const base = {
    version: 8 as const,
    glyphs: GLYPHS,
    sprite: `asset://map/sprite-${theme}`,
  };
  const background: LayerSpec = {
    id: 'background',
    type: 'background',
    paint: { 'background-color': m.bg },
  };
  if (!pmtilesPath) return { ...base, sources: {}, layers: [background] };
  return {
    ...base,
    sources: {
      basemap: {
        type: 'vector',
        url: `pmtiles://file://${pmtilesPath}`,
        attribution: MAP_ATTRIBUTION,
      },
    },
    layers: [
      background,
      {
        id: 'earth',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'earth',
        paint: { 'fill-color': m.land },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': m.water },
      },
      {
        // the tiles have no coast line; the edges where a tile is cut lie outside of what it shows
        id: 'shore',
        type: 'line',
        source: 'basemap',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'line-color': m.shore, 'line-width': 1 },
      },
      roads('roads-minor', ['minor_road', 'other', 'path'], m.minor, [0.3, 5]),
      ...(m.majorEdge ? [roads('roads-major-edge', ['major_road'], m.majorEdge, [1.8, 11])] : []),
      roads('roads-major', ['major_road'], m.major, [0.8, 9]),
      roads('roads-highway', ['highway'], m.motorway, [1.2, 11]),
      {
        id: 'boundaries',
        type: 'line',
        source: 'basemap',
        'source-layer': 'boundaries',
        paint: { 'line-color': m.border, 'line-width': 1, 'line-dasharray': [4, 2] },
      },
      {
        id: 'places',
        type: 'symbol',
        source: 'basemap',
        'source-layer': 'places',
        filter: ['==', ['get', 'kind'], 'locality'],
        layout: {
          'text-field': ['coalesce', ['get', 'name:fa'], ['get', 'name']],
          'text-font': ['Vazirmatn-Bold'],
          'text-size': ['match', ['get', 'kind_detail'], 'city', 22, 'town', 18, 15],
          'symbol-sort-key': ['get', 'sort_key'],
        },
        paint: { 'text-color': m.names, 'text-halo-color': m.halo, 'text-halo-width': 1.5 },
      },
    ],
  };
}
