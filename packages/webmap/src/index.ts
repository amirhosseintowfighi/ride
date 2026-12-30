/** The map in the browser, for the admin and the public web: our own tiles, no font or tile server. */
import { mapColours, mapImages, mark, type MapColours } from '@ride/ui';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { FetchSource, PMTiles, Protocol } from 'pmtiles';
import { shared } from './tiles';

export { maplibregl };
export type Bounds = [number, number, number, number];

/** A `.pmtiles` file on our own origin. Later ones are drawn over earlier ones. */
export interface Basemap {
  /** path on this origin */
  url: string;
  bbox?: Bounds;
}

export const IRAN: Bounds = [44, 25, 63.4, 39.8];

let protocol: Protocol | null = null;
// the bundler gives the worker file its own address
maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

type Layer = maplibregl.LayerSpecification;

/** What the browser asks for when the map is made; dark unless it says light. */
export const mapTheme = (): MapColours =>
  mapColours[window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'];

function layersOf(source: string, c: MapColours): Layer[] {
  const line = (kind: string, color: string, w: [number, number], id = kind): Layer => ({
    id: `${source}-${id}`,
    type: 'line',
    source,
    'source-layer': 'roads',
    filter: ['==', ['get', 'kind'], kind],
    paint: {
      'line-color': color,
      'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 7, w[0], 16, w[1]],
    },
  });
  return [
    {
      id: `${source}-earth`,
      type: 'fill',
      source,
      'source-layer': 'earth',
      paint: { 'fill-color': c.land },
    },
    {
      id: `${source}-water`,
      type: 'fill',
      source,
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': c.water },
    },
    {
      id: `${source}-shoreline`,
      type: 'line',
      source,
      'source-layer': 'water',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'line-color': c.shore, 'line-width': 1 },
    },
    line('minor_road', c.minor, [0.3, 5]),
    ...(c.majorCasing ? [line('major_road', c.majorCasing, [1.8, 11], 'major_casing')] : []),
    line('major_road', c.major, [0.8, 9]),
    line('highway', c.motorway, [1.2, 11]),
    {
      // drawn as text by the browser (nameLabels): it shapes Persian without a plugin or font files
      id: `${source}-places`,
      type: 'circle',
      source,
      'source-layer': 'places',
      filter: ['==', ['get', 'kind'], 'locality'],
      paint: { 'circle-radius': 3, 'circle-color': c.name },
    },
  ];
}

const addressOf = (b: Basemap) => window.location.origin + b.url;

export const mapStyle = (basemaps: Basemap[], c: MapColours): maplibregl.StyleSpecification => ({
  version: 8,
  sources: Object.fromEntries(
    basemaps.map((b, i) => [
      `base${i}`,
      {
        type: 'vector' as const,
        url: `pmtiles://${addressOf(b)}`,
        attribution: '© مشارکت‌کنندگان OpenStreetMap',
      },
    ]),
  ),
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': c.land } },
    ...basemaps.flatMap((_, i) => layersOf(`base${i}`, c)),
  ],
});

const FA = {
  'NavigationControl.ZoomIn': 'نزدیک‌تر',
  'NavigationControl.ZoomOut': 'دورتر',
  'GeolocateControl.FindMyLocation': 'جای من',
  'GeolocateControl.LocationNotAvailable': 'موقعیت در دسترس نیست',
  'AttributionControl.ToggleAttribution': 'منبع نقشه',
  'Map.Title': 'نقشه',
  'Marker.Title': 'نشان روی نقشه',
  'CooperativeGesturesHandler.WindowsHelpText': 'برای بزرگ‌نمایی، Ctrl را نگه دارید و بچرخانید',
  'CooperativeGesturesHandler.MacHelpText': 'برای بزرگ‌نمایی، ⌘ را نگه دارید و بچرخانید',
  'CooperativeGesturesHandler.MobileHelpText': 'نقشه را با دو انگشت جابه‌جا کنید',
};

/** A map with zoom buttons and town names. `ready` fires once sources and layers can be added. */
export function createMap(
  container: HTMLElement,
  basemaps: Basemap[],
  options: Partial<maplibregl.MapOptions>,
  ready: (map: maplibregl.Map) => void,
): maplibregl.Map {
  if (!protocol) {
    protocol = new Protocol();
    maplibregl.addProtocol('pmtiles', protocol.tile);
  }
  for (const b of basemaps) {
    const url = addressOf(b);
    if (!protocol.get(url)) protocol.add(new PMTiles(shared(new FetchSource(url))));
  }
  const map = new maplibregl.Map({
    container,
    style: mapStyle(basemaps, mapTheme()),
    ...(options.center ? {} : { bounds: IRAN }),
    attributionControl: { compact: false },
    locale: FA,
    ...options,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  // not 'load': that waits for every tile, and a slow map must not block the page
  map.once('style.load', () => ready(map));
  const towns = basemaps.map((_, i) => `base${i}-places`);
  if (towns.length)
    nameLabels(map, towns, (p) => String(p['name:fa'] ?? p.name ?? ''), {
      sort: (p) => Number(p.sort_key ?? 0),
    });
  return map;
}

const nameCss = ({ name, halo }: MapColours) =>
  `color:${name};font-size:12px;text-shadow:${Array(4).fill(`0 0 2px ${halo}`).join()}`;

/** Names of the first features in view, as plain HTML; drawn again whenever the map comes to rest. */
export function nameLabels(
  map: maplibregl.Map,
  layers: string[],
  nameOf: (properties: Record<string, unknown>) => string,
  {
    sort,
    key = nameOf,
    minZoom = 0,
    max = 25,
    anchor = 'bottom',
    offset,
    css = nameCss(mapTheme()),
  }: {
    sort?: (p: Record<string, unknown>) => number;
    /** what makes two features the same; by default their name */
    key?: (p: Record<string, unknown>) => string;
    minZoom?: number;
    max?: number;
    anchor?: maplibregl.PositionAnchor;
    offset?: [number, number];
    css?: string;
  } = {},
) {
  let shown: maplibregl.Marker[] = [];
  map.on('idle', () => {
    for (const m of shown) m.remove();
    shown = [];
    if (map.getZoom() < minZoom) return;
    const seen = new Set<string>();
    shown = map
      .queryRenderedFeatures({ layers })
      .sort((a, b) => (sort ? sort(a.properties) - sort(b.properties) : 0))
      .filter((f) => {
        const k = key(f.properties);
        if (!k || seen.has(k) || f.geometry.type !== 'Point') return false;
        seen.add(k);
        return true;
      })
      .slice(0, max)
      .map((f) => {
        const el = document.createElement('span');
        el.textContent = nameOf(f.properties);
        el.dir = 'rtl';
        el.style.cssText = `${css};pointer-events:none`;
        return new maplibregl.Marker({ element: el, anchor, offset })
          .setLngLat((f.geometry as { coordinates: number[] }).coordinates as [number, number])
          .addTo(map);
      });
  });
}

/** The symbols of places, for `icon-image`. They are empty until the browser has drawn them. */
export function addPlaceImages(map: maplibregl.Map) {
  const pixelRatio = 2;
  const size = mark.size * pixelRatio;
  for (const [name, svg] of Object.entries(mapImages)) {
    map.addImage(
      name,
      { width: size, height: size, data: new Uint8Array(size * size * 4) },
      { pixelRatio },
    );
    const img = new Image(size, size);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const g = canvas.getContext('2d')!;
      g.drawImage(img, 0, 0, size, size);
      // the page may have closed the map by now
      if (map.hasImage(name)) map.updateImage(name, g.getImageData(0, 0, size, size));
    };
    img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
}

type Line = readonly (readonly [number, number])[];
export const lineFeature = (line: Line) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'LineString' as const, coordinates: line as [number, number][] },
});

/** The two layers of a route, the lower one first. */
export function routeLayers(source: string): maplibregl.LineLayerSpecification[] {
  const c = mapTheme();
  return (
    [
      ['casing', c.routeCasing, 9],
      ['line', c.route, 5],
    ] as const
  ).map(([id, color, width]) => ({
    id: `${source}-${id}`,
    type: 'line',
    source,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  }));
}

export function boundsOf(points: Line): maplibregl.LngLatBounds {
  const bounds = new maplibregl.LngLatBounds();
  for (const p of points) bounds.extend(p as [number, number]);
  return bounds;
}

/** «۱», «۲»…: the points of a trip in their order. Returns how to take them off again. */
export function numberPoints(
  map: maplibregl.Map,
  points: readonly { lat: number; lon: number }[],
): () => void {
  const markers = points.map((p, i) => {
    const el = document.createElement('span');
    el.textContent = (i + 1).toLocaleString('fa-IR');
    el.style.cssText =
      `background:${mark.disc};color:${mark.symbol};border:2px solid ${mark.rim};border-radius:50%;width:28px;height:28px;` +
      'display:grid;place-items:center;font-weight:700;line-height:1;pointer-events:none';
    return new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
  });
  return () => markers.forEach((m) => m.remove());
}
