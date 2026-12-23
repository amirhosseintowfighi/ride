import type { StyleSpecification } from '@maplibre/maplibre-react-native';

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

const BACKGROUND: LayerSpec = {
  id: 'background',
  type: 'background',
  paint: { 'background-color': '#dfe9ee' },
};

/**
 * Daylight style over the Protomaps v4 schema. `pmtilesPath` is an absolute path on the device;
 * null = no pack downloaded, an empty map that can still show a route.
 */
export function mapStyle(pmtilesPath: string | null): StyleSpecification {
  if (!pmtilesPath) return { version: 8, glyphs: GLYPHS, sources: {}, layers: [BACKGROUND] };
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      basemap: {
        type: 'vector',
        url: `pmtiles://file://${pmtilesPath}`,
        attribution: MAP_ATTRIBUTION,
      },
    },
    layers: [
      BACKGROUND,
      {
        id: 'earth',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'earth',
        paint: { 'fill-color': '#f6f3ec' },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#a9cfe4' },
      },
      roads('roads-minor', ['minor_road', 'other', 'path'], '#b8b0a2', [0.3, 5]),
      roads('roads-major', ['major_road'], '#e09a3e', [0.8, 9]),
      roads('roads-highway', ['highway'], '#b4432f', [1.2, 11]),
      {
        id: 'boundaries',
        type: 'line',
        source: 'basemap',
        'source-layer': 'boundaries',
        paint: { 'line-color': '#7a6f8f', 'line-width': 1, 'line-dasharray': [4, 2] },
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
        paint: { 'text-color': '#1c1917', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
      },
    ],
  };
}
