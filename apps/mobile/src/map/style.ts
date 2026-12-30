import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import { mapColours, type MapColours, type MapTheme } from '@ride/ui';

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

const background = (c: MapColours): LayerSpec => ({
  id: 'background',
  type: 'background',
  paint: { 'background-color': c.land },
});

/**
 * Our style over the Protomaps v4 schema. `pmtilesPath` is an absolute path on the device;
 * null = no pack downloaded, an empty map that can still show a route.
 */
export function mapStyle(
  pmtilesPath: string | null,
  theme: MapTheme = 'light',
): StyleSpecification {
  const c = mapColours[theme];
  if (!pmtilesPath) return { version: 8, glyphs: GLYPHS, sources: {}, layers: [background(c)] };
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
      background(c),
      {
        id: 'earth',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'earth',
        paint: { 'fill-color': c.land },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': c.water },
      },
      {
        id: 'shoreline',
        type: 'line',
        source: 'basemap',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'line-color': c.shore, 'line-width': 1 },
      },
      roads('roads-minor', ['minor_road', 'other', 'path'], c.minor, [0.3, 5]),
      ...(c.majorCasing
        ? [roads('roads-major-casing', ['major_road'], c.majorCasing, [1.8, 11])]
        : []),
      roads('roads-major', ['major_road'], c.major, [0.8, 9]),
      roads('roads-highway', ['highway'], c.motorway, [1.2, 11]),
      {
        id: 'boundaries',
        type: 'line',
        source: 'basemap',
        'source-layer': 'boundaries',
        paint: { 'line-color': c.border, 'line-width': 1, 'line-dasharray': [4, 2] },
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
        paint: { 'text-color': c.name, 'text-halo-color': c.halo, 'text-halo-width': 1.5 },
      },
    ],
  };
}

/** The line of a route and what lies under it. Wider while riding: it is read at a glance. */
export function routePaint(theme: MapTheme, wide = false) {
  const c = mapColours[theme];
  return {
    casing: { 'line-color': c.routeCasing, 'line-width': wide ? 16 : 9 },
    line: { 'line-color': c.route, 'line-width': wide ? 10 : 5 },
  };
}
