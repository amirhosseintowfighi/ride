/**
 * Provider contract suites. Every implementation (mock and real) must pass the suite for its
 * interface. Mocks run in `pnpm test`; real adapters run the same suite in their own
 * opt-in integration tests (they need network + keys).
 */
import { haversineM } from '@ride/geo';
import { describe, expect, it } from 'vitest';
import type { ElevationProvider } from '../elevation';
import type { GeocodingProvider } from '../geocoding';
import type { NotificationProvider } from '../notification';
import type { PaymentProvider } from '../payment';
import type { RoadAttributesProvider } from '../roadAttributes';
import type { RouteRequest, RoutingProvider } from '../routing';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import type { StorageProvider } from '../storage';
import type { TileProvider } from '../tile';
import type { WeatherProvider } from '../weather';

const TEHRAN = { lat: 35.6892, lon: 51.389 };
const CHALUS = { lat: 36.655, lon: 51.4204 };
const KARAJ = { lat: 35.84, lon: 50.9391 };

const baseRequest: RouteRequest = {
  waypoints: [TEHRAN, KARAJ, CHALUS],
  avoidMotorway: true,
  avoidTrunk: false,
  avoidUnpaved: false,
  avoidFerries: true,
  alternatives: 0,
};

export function routingContract(make: () => RoutingProvider) {
  describe(`RoutingProvider contract: ${make().name}`, () => {
    it('returns at least one route that starts/ends at the waypoints', async () => {
      const [r] = await make().route(baseRequest);
      expect(r).toBeDefined();
      expect(haversineM(r!.geometry[0]!, TEHRAN)).toBeLessThan(2_000);
      expect(haversineM(r!.geometry.at(-1)!, CHALUS)).toBeLessThan(2_000);
      expect(r!.distanceM).toBeGreaterThan(haversineM(TEHRAN, CHALUS));
      expect(r!.providerDurationS).toBeGreaterThan(0);
    });
    it('maneuvers start with depart, end with arrive, and are ordered by distance', async () => {
      const [r] = await make().route(baseRequest);
      const m = r!.maneuvers;
      expect(m[0]!.type).toBe('depart');
      expect(m.at(-1)!.type).toBe('arrive');
      for (let i = 1; i < m.length; i++) {
        expect(m[i]!.distanceFromStartM).toBeGreaterThanOrEqual(m[i - 1]!.distanceFromStartM);
      }
    });
    it('reports unsupported preferences as warnings instead of dropping them silently', async () => {
      const p = make();
      const caps = p.capabilities();
      const [r] = await p.route({
        ...baseRequest,
        avoidUnpaved: true,
        avoidTrunk: true,
        alternatives: 2,
      });
      if (!caps.avoidUnpaved) expect(r!.warnings).toContain('avoid_unpaved_not_supported');
      if (!caps.avoidTrunk) expect(r!.warnings).toContain('avoid_trunk_not_supported');
      if (!caps.alternatives) expect(r!.warnings).toContain('alternatives_not_supported');
    });
    it('rejects fewer than 2 waypoints', async () => {
      await expect(make().route({ ...baseRequest, waypoints: [TEHRAN] })).rejects.toThrow();
    });
  });
}

export function geocodingContract(make: () => GeocodingProvider, knownName: string) {
  describe(`GeocodingProvider contract: ${make().name}`, () => {
    it('finds a known place, including with Arabic-letter spelling variants', async () => {
      const p = make();
      expect((await p.search({ text: knownName })).length).toBeGreaterThan(0);
      const arabic = knownName.replace(/ی/g, 'ي').replace(/ک/g, 'ك');
      expect((await p.search({ text: arabic })).length).toBeGreaterThan(0);
    });
    it('returns [] for empty query and respects limit', async () => {
      const p = make();
      expect(await p.search({ text: '   ' })).toEqual([]);
      expect(
        (await p.search({ text: knownName.slice(0, 1), limit: 1 })).length,
      ).toBeLessThanOrEqual(1);
    });
    it('reverse returns null far from anything (honest unknown)', async () => {
      expect(await make().reverse({ lat: 0, lon: 0 })).toBeNull();
    });
  });
}

export function elevationContract(make: () => ElevationProvider) {
  describe(`ElevationProvider contract: ${make().name}`, () => {
    it('returns one value per point, in order', async () => {
      const pts = [TEHRAN, KARAJ, CHALUS];
      const e = await make().elevations(pts);
      expect(e).toHaveLength(3);
      for (const v of e) if (v !== null) expect(v).toBeGreaterThan(-500);
    });
    it('handles empty input', async () => {
      expect(await make().elevations([])).toEqual([]);
    });
  });
}

export function roadAttributesContract(make: () => RoadAttributesProvider) {
  describe(`RoadAttributesProvider contract: ${make().name}`, () => {
    it('segments are contiguous and cover the whole line', async () => {
      const line = [TEHRAN, KARAJ, CHALUS];
      const segs = await make().attributesAlong(line);
      expect(segs[0]!.fromIndex).toBe(0);
      expect(segs.at(-1)!.toIndex).toBe(line.length - 1);
      for (let i = 1; i < segs.length; i++) expect(segs[i]!.fromIndex).toBe(segs[i - 1]!.toIndex);
    });
  });
}

export function weatherContract(make: () => WeatherProvider) {
  describe(`WeatherProvider contract: ${make().name}`, () => {
    it('returns one sample per query with an hourly slot', async () => {
      const at = new Date(Date.now() + 2 * 3_600_000);
      const s = await make().hourly([
        { location: TEHRAN, at },
        { location: CHALUS, at },
      ]);
      expect(s).toHaveLength(2);
      expect(s[0]!.slot.getUTCMinutes()).toBe(0);
      expect(s[0]!.slot.getTime()).toBeLessThanOrEqual(at.getTime());
    });
    it('beyond the horizon it returns nulls, not guesses', async () => {
      const p = make();
      const at = new Date(Date.now() + (p.horizonHours + 24) * 3_600_000);
      const [s] = await p.hourly([{ location: TEHRAN, at }]);
      expect(s!.gustKph).toBeNull();
      expect(s!.tempC).toBeNull();
    });
  });
}

export function notificationContract(make: () => NotificationProvider) {
  describe(`NotificationProvider contract: ${make().name}`, () => {
    it('sends OTP, SMS and push without throwing', async () => {
      const p = make();
      await p.sendOtp('+989121234567', '123456');
      await p.sendSms('+989121234567', 'سلام');
      await p.sendPush('user-1', 'عنوان', 'متن');
    });
  });
}

export function paymentContract(make: () => PaymentProvider) {
  describe(`PaymentProvider contract: ${make().name}`, () => {
    it('creates a checkout whose ref can be verified', async () => {
      const p = make();
      const c = await p.createCheckout({
        userId: 'u',
        plan: 'pro',
        amountRial: 10_000_000,
        callbackUrl: 'http://localhost/cb',
      });
      expect(c.providerRef).toBeTruthy();
      expect(() => new URL(c.redirectUrl)).not.toThrow();
      const v = await p.verify(c.providerRef, 10_000_000);
      expect(v.providerRef).toBe(c.providerRef);
      expect(['paid', 'failed']).toContain(v.status);
    });
  });
}

export function storageContract(make: () => StorageProvider) {
  describe(`StorageProvider contract: ${make().name}`, () => {
    it('put/get/exists/delete round-trip', async () => {
      const s = make();
      const key = 'contract/test/hello.txt';
      await s.put(key, Buffer.from('سلام'), 'text/plain');
      expect(await s.exists(key)).toBe(true);
      expect((await s.get(key))!.toString('utf8')).toBe('سلام');
      await s.delete(key);
      expect(await s.exists(key)).toBe(false);
      expect(await s.get(key)).toBeNull();
      expect(await s.stat(key)).toBeNull();
      expect(await s.getStream(key)).toBeNull();
    });
    it('putFile streams a file; stat gives the exact size; ranges are inclusive', async () => {
      const s = make();
      const dir = await mkdtemp(join(tmpdir(), 'ride-contract-'));
      const path = join(dir, 'blob.bin');
      const body = Buffer.from(Array.from({ length: 70_000 }, (_, i) => i % 251));
      await writeFile(path, body);
      const key = 'contract/test/blob.bin';
      await s.putFile(key, path, 'application/octet-stream');
      expect(await s.stat(key)).toEqual({ bytes: body.length });
      const part = await readAll(await s.getStream(key, { start: 1000, end: 1999 }));
      expect(part.equals(body.subarray(1000, 2000))).toBe(true);
      expect((await readAll(await s.getStream(key))).equals(body)).toBe(true);
      await s.delete(key);
      await rm(dir, { recursive: true, force: true });
    });
    it('rejects path traversal keys', async () => {
      await expect(make().put('../evil', Buffer.from('x'), 'text/plain')).rejects.toThrow();
      await expect(make().put('/abs', Buffer.from('x'), 'text/plain')).rejects.toThrow();
    });
  });
}

async function readAll(s: Readable | null): Promise<Buffer> {
  if (!s) throw new Error('missing object');
  const chunks: Buffer[] = [];
  for await (const c of s) chunks.push(Buffer.from(c as Uint8Array));
  return Buffer.concat(chunks);
}

export function tileContract(make: () => TileProvider) {
  describe(`TileProvider contract: ${make().name}`, () => {
    it('lists packs with exact sizes and checksums', async () => {
      for (const pack of await make().listPacks()) {
        expect(pack.bytes).toBeGreaterThanOrEqual(0);
        expect(pack.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(pack.minZoom).toBeLessThanOrEqual(pack.maxZoom);
        expect(pack.files.reduce((n, f) => n + f.bytes, 0)).toBe(pack.bytes);
      }
    });
  });
}
