/** The map in the browser, for the admin and the public web: our own tiles, no font or tile server. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { FetchSource, PMTiles, Protocol } from 'pmtiles';
import { mapColours, mapSymbols, SYMBOL_SIZE, symbolSvg, type MapTheme } from '@ride/ui';
import { addressOf, mapStyle, type Basemap, type Bounds } from './style';
import { shared } from './tiles';

export { maplibregl };
export { routeLayers, type Basemap, type Bounds } from './style';

export const IRAN: Bounds = [44, 25, 63.4, 39.8];

let protocol: Protocol | null = null;
// the bundler gives the worker file its own address
maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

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

/** `data-theme`, on the page or on a part of it, decides; without one the browser does. */
export const themeAt = (el: Element): MapTheme => {
  const said = el.closest('[data-theme]')?.getAttribute('data-theme');
  if (said) return said === 'light' ? 'light' : 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
};
export const coloursOf = (map: maplibregl.Map) => mapColours[themeAt(map.getContainer())];

/** picture points per px, enough for phones */
const SHARP = 3;
/** Gives the map the place symbols; a layer that uses them has to wait for this. */
export const addSymbols = (map: maplibregl.Map) =>
  Promise.all(
    mapSymbols
      .filter((name) => name.startsWith('place-'))
      .map(async (name) => {
        const px = SYMBOL_SIZE * SHARP;
        const image = new Image(px, px);
        image.src = `data:image/svg+xml,${encodeURIComponent(symbolSvg(name, themeAt(map.getContainer())))}`;
        await image.decode();
        map.addImage(name, image, { pixelRatio: SHARP });
      }),
  );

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
    const url = addressOf(b, window.location.origin);
    if (!protocol.get(url)) protocol.add(new PMTiles(shared(new FetchSource(url))));
  }
  const map = new maplibregl.Map({
    container,
    style: mapStyle(basemaps, themeAt(container), window.location.origin),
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

const nameCss = (map: maplibregl.Map) => {
  const { names, halo } = coloursOf(map);
  return `font-size:12px;color:${names};text-shadow:0 0 2px ${halo},0 0 3px ${halo},0 0 3px ${halo}`;
};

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
    css = nameCss(map),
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

type Line = readonly (readonly [number, number])[];
export const lineFeature = (line: Line) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'LineString' as const, coordinates: line as [number, number][] },
});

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
  const { disc, ring } = coloursOf(map);
  const markers = points.map((p, i) => {
    const el = document.createElement('span');
    el.textContent = (i + 1).toLocaleString('fa-IR');
    el.style.cssText =
      `background:${disc};color:#fff;border:2px solid ${ring};border-radius:50%;width:28px;height:28px;` +
      'display:grid;place-items:center;font-weight:700;line-height:1;pointer-events:none';
    return new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
  });
  return () => markers.forEach((m) => m.remove());
}
