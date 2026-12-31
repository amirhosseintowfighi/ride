import type { LatLon } from '@ride/shared';

export * from './base';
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
