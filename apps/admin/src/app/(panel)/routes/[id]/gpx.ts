import { simplify } from '@ride/geo';
import { MAX_ROUTE_POINTS } from '@ride/shared';

export type Line = [lon: number, lat: number][];

/** The track of a GPX file, else its route; [] when there is none. Read in the browser. */
export function gpxLine(xml: string): Line {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const read = (tag: string) =>
    [...doc.getElementsByTagNameNS('*', tag)]
      .map((p) => ({ lat: Number(p.getAttribute('lat')), lon: Number(p.getAttribute('lon')) }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && (p.lat || p.lon));
  let points = read('trkpt');
  if (points.length < 2) points = read('rtept');
  if (points.length < 2) return [];
  // a recording has a point every second; 3 m keeps every bend
  if (points.length > 500) points = simplify(points, 3);
  return points
    .slice(0, MAX_ROUTE_POINTS)
    .map((p) => [Math.round(p.lon * 1e6) / 1e6, Math.round(p.lat * 1e6) / 1e6]);
}
