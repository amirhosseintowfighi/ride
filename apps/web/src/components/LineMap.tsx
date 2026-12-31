'use client';
import type { LatLon } from '@ride/shared';
import {
  boundsOf,
  createMap,
  lineFeature,
  numberPoints,
  routeLayers,
  themeAt,
  type Basemap,
} from '@ride/webmap';
import { useEffect, useRef } from 'react';

/** A road on our own map. Two fingers move the map, one finger goes on scrolling the page. */
export default function LineMap({
  line,
  basemaps,
  points = [],
  className = 'h-80 sm:h-96',
}: {
  line: [number, number][];
  basemaps: Basemap[];
  points?: readonly LatLon[];
  /** how high it is */
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef({ line, basemaps, points });
  useEffect(() => {
    const { line, basemaps, points } = start.current;
    const el = box.current!;
    const map = createMap(
      el,
      basemaps,
      { bounds: boundsOf(line), fitBoundsOptions: { padding: 40 }, cooperativeGestures: true },
      (m) => {
        m.addSource('line', { type: 'geojson', data: lineFeature(line) });
        for (const layer of routeLayers('line', themeAt(el))) m.addLayer(layer);
        numberPoints(m, points);
        el.dataset.ready = 'true';
      },
    );
    return () => map.remove();
  }, []);
  return (
    <div
      ref={box}
      dir="ltr"
      role="region"
      aria-label="مسیر روی نقشه"
      data-testid="line-map"
      className={`overflow-hidden rounded-card border border-line ${className}`}
    />
  );
}
