import type { TrackPoint } from './engine';

/** For tests: the points of a GPX as the phone would have recorded them. */
export const parseGpxPoints = (xml: string): TrackPoint[] =>
  [
    ...xml.matchAll(/lat="([-\d.]+)" lon="([-\d.]+)">(?:<ele>([-\d.]+)<\/ele>)?<time>([^<]+)</g),
  ].map(([, lat, lon, alt, time]) => ({
    t: Date.parse(time!),
    lat: Number(lat),
    lon: Number(lon),
    alt: alt === undefined ? null : Number(alt),
    acc: null,
    speed: null,
    heading: null,
  }));
