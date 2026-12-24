import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RideEngine } from './engine';
import { toGpx } from './gpx';
import { parseGpxPoints } from './testing';

const xsd = fileURLToPath(new URL('../fixtures/gpx-1.1.xsd', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'gpx-'));
const file = (name: string, text: string) => {
  const path = join(dir, name);
  writeFileSync(path, text);
  return path;
};
const has = (cmd: string) => !spawnSync(cmd, ['--version']).error;
/** CI has both tools; without them (a Windows laptop) only the text checks run */
const need = (cmd: string) => {
  if (!has(cmd) && process.env.CI) throw new Error(`${cmd} is missing in CI`);
  return has(cmd);
};
const validate = (path: string) =>
  spawnSync('xmllint', ['--noout', '--nonet', '--schema', xsd, path], { encoding: 'utf8' });

const engine = new RideEngine();
parseGpxPoints(readFileSync(new URL('../fixtures/reference.gpx', import.meta.url), 'utf8')).forEach(
  (p) => engine.add(p),
);
const { segments } = engine.stats();
const T = Date.UTC(2026, 4, 1, 4, 30);
const gpx = toGpx({ name: 'چالوس «تست» <&> "x"', startedAt: T, segments });

describe('GPX 1.1 export', () => {
  it('keeps every counted point, its height and its time', () => {
    const back = parseGpxPoints(gpx);
    expect(back).toHaveLength(segments.flat().length);
    expect(back[5]!.t).toBe(Math.round(segments.flat()[5]!.t / 1000) * 1000);
    expect(back[5]!.lat).toBeCloseTo(segments.flat()[5]!.lat, 6);
    expect(back[5]!.alt).toBeCloseTo(segments.flat()[5]!.alt!, 1);
  });
  it('a broken line becomes a new segment, and heights are optional', () => {
    const p = { t: T, lat: 36, lon: 51, alt: null, acc: null, speed: null, heading: null };
    const two = toGpx({ name: 'a', startedAt: T, segments: [[p, { ...p, t: T + 1000 }], [], [p]] });
    expect(two.match(/<trkseg>/g)).toHaveLength(2);
    expect(two).not.toContain('<ele>');
  });
  it('characters XML forbids are dropped', () => {
    expect(toGpx({ name: 'a\u0000\u0008b', startedAt: T, segments })).toContain('<name>ab</name>');
  });
  it.runIf(need('xmllint'))('is valid against the GPX 1.1 schema', () => {
    const r = validate(file('ride.gpx', gpx));
    expect(r.stderr).toContain('validates');
    expect(r.status).toBe(0);
  });
  it.runIf(need('xmllint'))('the schema does refuse a wrong file', () => {
    const wrong = [
      gpx.replace('version="1.1"', 'version="1.0"'),
      gpx.replace(/lat="[\d.]+"/, 'lat="99"'),
      gpx.replace(/<ele>([\d.]+)<\/ele><time>([^<]+)<\/time>/, '<time>$2</time><ele>$1</ele>'),
      gpx.replace('<trkseg>', '<speed>1</speed><trkseg>'),
      gpx.replace(/<time>[^<]+<\/time>/, '<time>yesterday</time>'),
    ];
    for (const [i, text] of wrong.entries()) {
      expect(text).not.toBe(gpx);
      expect(validate(file(`wrong${i}.gpx`, text)).status).not.toBe(0);
    }
  });
  it.runIf(need('ogrinfo'))('GDAL, which knows nothing about us, reads the same track', () => {
    const out = execFileSync('ogrinfo', ['-ro', '-so', file('gdal.gpx', gpx), 'track_points'], {
      encoding: 'utf8',
    });
    expect(out).toContain(`Feature Count: ${segments.flat().length}`);
    const track = execFileSync('ogrinfo', ['-ro', join(dir, 'gdal.gpx'), 'tracks'], {
      encoding: 'utf8',
      maxBuffer: 1e8,
    });
    expect(track).toContain('چالوس «تست» <&> "x"');
  });
});
