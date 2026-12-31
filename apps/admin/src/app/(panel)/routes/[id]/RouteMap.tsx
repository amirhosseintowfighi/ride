'use client';

import {
  boundsOf,
  coloursOf,
  createMap,
  lineFeature,
  routeLayers,
  themeAt,
  type Basemap as PackMap,
  type maplibregl,
} from '@ride/webmap';
import { useEffect, useRef, useState } from 'react';
import { TerraDraw, TerraDrawLineStringMode, TerraDrawSelectMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { Line } from './gpx';

export type MapMode = 'view' | 'draw' | 'edit';
export type Basemap = PackMap & { nameFa: string };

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
    const m = createMap(box.current!, basemaps, { doubleClickZoom: false }, (ready) => {
      ready.addSource('route', { type: 'geojson', data: lineFeature(latest.current.line) });
      for (const layer of routeLayers('route', themeAt(box.current!))) ready.addLayer(layer);
      setMap(ready);
    });
    return () => m.remove();
  }, []);

  // show the line, and move the view when it is a different one
  useEffect(() => {
    if (!map) return;
    (map.getSource('route') as maplibregl.GeoJSONSource).setData(lineFeature(line));
    if (mode !== 'view' || line.length < 2) return;
    map.fitBounds(boundsOf(line), { padding: 40, duration: 0 });
  }, [map, line, mode]);

  useEffect(() => {
    if (!map || mode === 'view') return;
    const show = (visibility: 'none' | 'visible') => {
      for (const id of ['route-edge', 'route']) map.setLayoutProperty(id, 'visibility', visibility);
    };
    show('none');
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawLineStringMode({
          styles: { lineStringColor: coloursOf(map).route as `#${string}`, lineStringWidth: 5 },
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
        { ...lineFeature(latest.current.line), properties: { mode: 'linestring' } },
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
      show('visible');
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
