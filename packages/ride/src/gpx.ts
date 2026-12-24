import type { TrackPoint } from './engine';

const NOT_XML = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
const escape = (s: string) =>
  s
    .replace(NOT_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const time = (t: number) =>
  new Date(Math.round(t / 1000) * 1000).toISOString().replace('.000Z', 'Z');

export interface GpxRide {
  name: string;
  /** milliseconds */
  startedAt: number;
  segments: readonly (readonly TrackPoint[])[];
}

/** GPX 1.1, one track. Checked against fixtures/gpx-1.1.xsd in the tests. */
export function toGpx({ name, startedAt, segments }: GpxRide): string {
  const title = escape(name);
  const out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Rekab" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">',
    `  <metadata><name>${title}</name><time>${time(startedAt)}</time></metadata>`,
    `  <trk>`,
    `    <name>${title}</name>`,
  ];
  for (const segment of segments) {
    if (!segment.length) continue;
    out.push('    <trkseg>');
    for (const p of segment) {
      const ele = p.alt === null ? '' : `<ele>${p.alt.toFixed(1)}</ele>`;
      out.push(
        `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${ele}<time>${time(p.t)}</time></trkpt>`,
      );
    }
    out.push('    </trkseg>');
  }
  out.push('  </trk>', '</gpx>', '');
  return out.join('\n');
}
