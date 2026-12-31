'use client';
import type { LatLon } from '@ride/shared';
import { boundsOf, createMap, numberPoints, type Basemap, type maplibregl } from '@ride/webmap';
import { useEffect, useRef, useState } from 'react';

/** The points so far; a tap adds one. */
export function PointMap({
  points,
  basemaps,
  onTap,
  label = 'نقطه‌های سفر روی نقشه',
  className = 'h-72 sm:h-96',
}: {
  points: readonly LatLon[];
  basemaps: Basemap[];
  onTap: (p: LatLon) => void;
  label?: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const start = useRef(basemaps);
  const tap = useRef(onTap);
  const near = useRef(false);
  useEffect(() => void (tap.current = onTap), [onTap]);
  useEffect(() => {
    const m = createMap(box.current!, start.current, { cooperativeGestures: true }, setMap);
    m.on('click', ({ lngLat }) => tap.current({ lat: lngLat.lat, lon: lngLat.lng }));
    return () => m.remove();
  }, []);
  useEffect(() => {
    if (!map) return;
    const remove = numberPoints(map, points);
    const seen = map.getBounds();
    const line = points.map((p): [number, number] => [p.lon, p.lat]);
    // come close once; after that, a point that was tapped is in view and the map stays where it is
    if (line.length && (!near.current || line.some((p) => !seen.contains(p)))) {
      near.current = true;
      map.fitBounds(boundsOf(line), { padding: 50, maxZoom: 10, animate: false });
    }
    return remove;
  }, [map, points]);
  return (
    <div
      ref={box}
      dir="ltr"
      role="region"
      aria-label={label}
      data-testid="point-map"
      data-ready={map ? 'true' : undefined}
      className={`cursor-crosshair overflow-hidden rounded-card border border-line ${className}`}
    />
  );
}
