import { mapColours, type MapTheme } from '@ride/ui';
import type { LayerSpecification, LineLayerSpecification, StyleSpecification } from 'maplibre-gl';

export type Bounds = [number, number, number, number];

/** A `.pmtiles` file on our own origin. Later ones are drawn over earlier ones. */
export interface Basemap {
  /** path on this origin */
  url: string;
  bbox?: Bounds;
}
export const addressOf = (b: Basemap, origin: string) => origin + b.url;

function layersOf(source: string, theme: MapTheme): LayerSpecification[] {
  const m = mapColours[theme];
  const line = (
    kind: string,
    color: string,
    w: [number, number],
    edge = 0,
  ): LayerSpecification => ({
    id: `${source}-${kind}${edge ? '-edge' : ''}`,
    type: 'line',
    source,
    'source-layer': 'roads',
    filter: ['==', ['get', 'kind'], kind],
    paint: {
      'line-color': color,
      'line-width': [
        'interpolate',
        ['exponential', 1.6],
        ['zoom'],
        7,
        w[0] + edge,
        16,
        w[1] + 2 * edge,
      ],
    },
  });
  const areas: LineLayerSpecification['filter'] = ['==', ['geometry-type'], 'Polygon'];
  return [
    {
      id: `${source}-earth`,
      type: 'fill',
      source,
      'source-layer': 'earth',
      paint: { 'fill-color': m.land },
    },
    {
      id: `${source}-water`,
      type: 'fill',
      source,
      'source-layer': 'water',
      filter: areas,
      paint: { 'fill-color': m.water },
    },
    {
      // the tiles have no coast line; the edges where a tile is cut lie outside of what it shows
      id: `${source}-shore`,
      type: 'line',
      source,
      'source-layer': 'water',
      filter: areas,
      paint: { 'line-color': m.shore, 'line-width': 1 },
    },
    line('minor_road', m.minor, [0.3, 5]),
    ...(m.majorEdge ? [line('major_road', m.majorEdge, [0.8, 9], 1)] : []),
    line('major_road', m.major, [0.8, 9]),
    line('highway', m.motorway, [1.2, 11]),
    {
      // drawn as text by the browser (nameLabels): it shapes Persian without a plugin or font files
      id: `${source}-places`,
      type: 'circle',
      source,
      'source-layer': 'places',
      filter: ['==', ['get', 'kind'], 'locality'],
      paint: { 'circle-radius': 3, 'circle-color': m.names },
    },
  ];
}

export const mapStyle = (
  basemaps: Basemap[],
  theme: MapTheme,
  origin: string,
): StyleSpecification => ({
  version: 8,
  sources: Object.fromEntries(
    basemaps.map((b, i) => [
      `base${i}`,
      {
        type: 'vector' as const,
        url: `pmtiles://${addressOf(b, origin)}`,
        attribution: '© مشارکت‌کنندگان OpenStreetMap',
      },
    ]),
  ),
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': mapColours[theme].bg },
    },
    ...basemaps.flatMap((_, i) => layersOf(`base${i}`, theme)),
  ],
});

/** A route with its edge, in the order in which they are added. */
export function routeLayers(source: string, theme: MapTheme): LineLayerSpecification[] {
  const { route, routeEdge } = mapColours[theme];
  const line = (id: string, color: string, width: number): LineLayerSpecification => ({
    id,
    type: 'line',
    source,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  });
  return [line(`${source}-edge`, routeEdge, 9), line(source, route, 5)];
}
