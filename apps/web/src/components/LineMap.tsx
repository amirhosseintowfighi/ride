'use client';
import type { LatLon } from '@ride/shared';
import { boundsOf, createMap, lineFeature, numberPoints, type Basemap } from '@ride/webmap';
import { useEffect, useRef } from 'react';

/** A road on our own map. Two fingers move the map, one finger goes on scrolling the page. */
export default function LineMap({
  line,
  basemaps,
  points = [],
}: {
  line: [number, number][];
  basemaps: Basemap[];
  points?: readonly LatLon[];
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
        for (const [id, color, width] of [
          ['casing', '#ffffff', 9],
          ['line', '#c2410c', 5],
        ] as const)
          m.addLayer({
            id,
            type: 'line',
            source: 'line',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': color, 'line-width': width },
          });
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
      className="h-80 overflow-hidden rounded-lg border border-edge sm:h-96"
    />
  );
}
