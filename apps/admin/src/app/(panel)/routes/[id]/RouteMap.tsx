'use client';

import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Protocol } from 'pmtiles';
import { useEffect, useRef, useState } from 'react';
import { TerraDraw, TerraDrawLineStringMode, TerraDrawSelectMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { Line } from './gpx';

export type MapMode = 'view' | 'draw' | 'edit';
export interface Basemap {
  url: string;
  nameFa: string;
  bbox: [number, number, number, number];
}

const IRAN: [number, number, number, number] = [44, 25, 63.4, 39.8];
let protocol: Protocol | null = null;
// the bundler gives the worker file its own address
maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

function style(basemaps: Basemap[]): maplibregl.StyleSpecification {
  const line = (id: string, source: string, kind: string, color: string, w: [number, number]) => ({
    id: `${source}-${id}`,
    type: 'line' as const,
    source,
    'source-layer': 'roads',
    filter: ['==', ['get', 'kind'], kind] as maplibregl.FilterSpecification,
    paint: {
      'line-color': color,
      'line-width': [
        'interpolate',
        ['exponential', 1.6],
        ['zoom'],
        7,
        w[0],
        16,
        w[1],
      ] as maplibregl.ExpressionSpecification,
    },
  });
  return {
    version: 8,
    sources: Object.fromEntries(
      basemaps.map((b, i) => [
        `base${i}`,
        {
          type: 'vector' as const,
          url: `pmtiles://${window.location.origin}${b.url}`,
          attribution: '© مشارکت‌کنندگان OpenStreetMap',
        },
      ]),
    ),
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#eef0f2' } },
      ...basemaps.flatMap((_, i) => {
        const source = `base${i}`;
        return [
          {
            id: `${source}-earth`,
            type: 'fill' as const,
            source,
            'source-layer': 'earth',
            paint: { 'fill-color': '#f6f3ec' },
          },
          {
            id: `${source}-water`,
            type: 'fill' as const,
            source,
            'source-layer': 'water',
            filter: ['==', ['geometry-type'], 'Polygon'] as maplibregl.FilterSpecification,
            paint: { 'fill-color': '#a9cfe4' },
          },
          line('minor', source, 'minor_road', '#b8b0a2', [0.3, 5]),
          line('major', source, 'major_road', '#e09a3e', [0.8, 9]),
          line('highway', source, 'highway', '#6b7280', [1.2, 11]),
          {
            // drawn as text by the browser (below): it shapes Persian without a plugin or font files
            id: `${source}-places`,
            type: 'circle' as const,
            source,
            'source-layer': 'places',
            filter: ['==', ['get', 'kind'], 'locality'] as maplibregl.FilterSpecification,
            paint: { 'circle-radius': 3, 'circle-color': '#1c1917' },
          },
        ];
      }),
    ],
  };
}

/** Names of the largest towns in view, as plain HTML. */
function labelTowns(map: maplibregl.Map, old: maplibregl.Marker[]): maplibregl.Marker[] {
  for (const m of old) m.remove();
  const layers = map
    .getStyle()
    .layers.filter((l) => l.id.endsWith('-places'))
    .map((l) => l.id);
  if (layers.length === 0) return [];
  const seen = new Set<string>();
  return map
    .queryRenderedFeatures({ layers })
    .sort((a, b) => Number(a.properties.sort_key ?? 0) - Number(b.properties.sort_key ?? 0))
    .filter((f) => {
      const name = String(f.properties['name:fa'] ?? f.properties.name ?? '');
      if (!name || seen.has(name) || f.geometry.type !== 'Point') return false;
      seen.add(name);
      return true;
    })
    .slice(0, 25)
    .map((f) => {
      const el = document.createElement('span');
      el.textContent = String(f.properties['name:fa'] ?? f.properties.name);
      el.dir = 'rtl';
      el.style.cssText = 'font-size:12px;text-shadow:0 0 3px #fff,0 0 3px #fff;pointer-events:none';
      return new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
        .addTo(map);
    });
}

const feature = (line: Line) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'LineString' as const, coordinates: line },
});

export function RouteMap({
  line,
  mode,
  basemaps,
  onChange,
  onDrawn,
}: {
  line: Line;
  mode: MapMode;
  basemaps: Basemap[];
  onChange: (line: Line) => void;
  onDrawn: (line: Line) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const latest = useRef({ line, onChange, onDrawn });
  useEffect(() => {
    latest.current = { line, onChange, onDrawn };
  });

  // one map for the life of the page; a saved route remounts it (its key changes)
  useEffect(() => {
    if (!protocol) {
      protocol = new Protocol();
      maplibregl.addProtocol('pmtiles', protocol.tile);
    }
    const m = new maplibregl.Map({
      container: box.current!,
      style: style(basemaps),
      bounds: IRAN,
      attributionControl: { compact: false },
      doubleClickZoom: false,
    });
    let labels: maplibregl.Marker[] = [];
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    // not 'load': that waits for every tile, and a slow map must not block the editor
    m.once('style.load', () => {
      m.addSource('route', { type: 'geojson', data: feature(latest.current.line) });
      m.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#1d4ed8', 'line-width': 4 },
      });
      setMap(m);
    });
    m.on('idle', () => {
      labels = labelTowns(m, labels);
    });
    return () => m.remove();
  }, []);

  // show the line, and move the view when it is a different one
  useEffect(() => {
    if (!map) return;
    (map.getSource('route') as maplibregl.GeoJSONSource).setData(feature(line));
    if (mode !== 'view' || line.length < 2) return;
    const bounds = new maplibregl.LngLatBounds();
    for (const p of line) bounds.extend(p);
    map.fitBounds(bounds, { padding: 40, duration: 0 });
  }, [map, line, mode]);

  useEffect(() => {
    if (!map || mode === 'view') return;
    map.setLayoutProperty('route', 'visibility', 'none');
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawLineStringMode({
          styles: { lineStringColor: '#1d4ed8', lineStringWidth: 4 },
        }),
        new TerraDrawSelectMode({
          flags: {
            linestring: {
              feature: { coordinates: { midpoints: true, draggable: true, deletable: true } },
            },
          },
        }),
      ],
    });
    const current = () => {
      const f = draw.getSnapshot().find((x) => x.properties.mode === 'linestring');
      if (f?.geometry.type !== 'LineString') return null;
      return f.geometry.coordinates.map(([lon, lat]): [number, number] => [
        Math.round(lon! * 1e6) / 1e6,
        Math.round(lat! * 1e6) / 1e6,
      ]);
    };
    draw.start();
    if (mode === 'draw') draw.setMode('linestring');
    else {
      const [added] = draw.addFeatures([
        { ...feature(latest.current.line), properties: { mode: 'linestring' } },
      ]);
      draw.setMode('select');
      if (added?.id !== undefined && added.valid) draw.selectFeature(added.id);
    }
    draw.on('finish', () => {
      const next = current();
      if (!next || next.length < 2) return;
      if (mode === 'draw') latest.current.onDrawn(next);
      else latest.current.onChange(next);
    });
    return () => {
      draw.stop();
      map.setLayoutProperty('route', 'visibility', 'visible');
    };
  }, [map, mode]);

  return (
    <div
      ref={box}
      dir="ltr"
      data-testid="route-map"
      data-ready={map ? 'true' : 'false'}
      className="h-[28rem] overflow-hidden rounded-md border border-zinc-300"
    />
  );
}
