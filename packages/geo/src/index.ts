import type { LatLon } from '@ride/shared';

export const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres. */
export function haversineM(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing a→b in degrees [0, 360). */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δλ = toRad(b.lon - a.lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest signed turn from heading h1 to h2, in degrees (-180, 180]. Positive = right turn. */
export function headingDelta(h1: number, h2: number): number {
  let d = (((h2 - h1) % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

/** Linear interpolation in lat/lon space — fine for the short (<1 km) steps we use it for. */
export function lerp(a: LatLon, b: LatLon, f: number): LatLon {
  return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
}

export function lineLengthM(line: readonly LatLon[]): number {
  let total = 0;
  for (let i = 1; i < line.length; i++) total += haversineM(line[i - 1]!, line[i]!);
  return total;
}

export * from './profile';
export * from './simplify';

/** Decode an encoded polyline (5 decimals). Throws on a line that is cut short. */
export function decodePolyline(line: string): LatLon[] {
  const out: LatLon[] = [];
  let i = 0;
  const next = (): number => {
    let value = 0;
    let shift = 0;
    for (;;) {
      const c = line.charCodeAt(i++) - 63;
      if (!(c >= 0 && c < 64)) throw new RangeError('bad polyline');
      value |= (c & 0x1f) << shift;
      if (c < 0x20) return value & 1 ? ~(value >> 1) : value >> 1;
      shift += 5;
    }
  };
  let lat = 0;
  let lon = 0;
  while (i < line.length) {
    lat += next();
    lon += next();
    out.push({ lat: lat / 1e5, lon: lon / 1e5 });
  }
  return out;
}
