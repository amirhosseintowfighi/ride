import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import {
  elevationContract,
  geocodingContract,
  notificationContract,
  paymentContract,
  roadAttributesContract,
  routingContract,
  storageContract,
  tileContract,
  weatherContract,
} from './contracts';
import { MockElevationProvider } from './elevation';
import { ProviderNotImplementedError } from './errors';
import { MockGeocodingProvider } from './geocoding';
import { createProviders, providerNames } from './index';
import { MockNotificationProvider } from './notification';
import { MockPaymentProvider } from './payment';
import { MockRoadAttributesProvider } from './roadAttributes';
import { MockRoutingProvider } from './routing';
import { LocalStorageProvider } from './storage';
import { PACK_CATALOG_KEY } from '../packs/catalog';
import { MockTileProvider, PmtilesTileProvider } from './tile';
import { MockWeatherProvider } from './weather';
import { TEST_ENV } from '../test/helpers';

const tmpStorage = () => new LocalStorageProvider(mkdtempSync(join(tmpdir(), 'ride-storage-')));

routingContract(() => new MockRoutingProvider());
geocodingContract(() => new MockGeocodingProvider(), 'رامسر');
elevationContract(() => new MockElevationProvider());
roadAttributesContract(() => new MockRoadAttributesProvider());
weatherContract(() => new MockWeatherProvider('fair'));
notificationContract(() => new MockNotificationProvider());
paymentContract(() => new MockPaymentProvider('succeed'));
paymentContract(() => new MockPaymentProvider('fail'));
storageContract(tmpStorage);
tileContract(() => new MockTileProvider());
tileContract(() => new PmtilesTileProvider(tmpStorage()));

describe('mock specifics', () => {
  it('mock routing flags its geometry as synthetic', async () => {
    const [r] = await new MockRoutingProvider().route({
      waypoints: [
        { lat: 35.7, lon: 51.4 },
        { lat: 36.6, lon: 51.4 },
      ],
      avoidMotorway: true,
      avoidTrunk: false,
      avoidUnpaved: false,
      avoidFerries: true,
      alternatives: 0,
    });
    expect(r!.warnings).toContain('mock_geometry');
  });
  it('mock notification exposes the last OTP per phone', async () => {
    const n = new MockNotificationProvider();
    await n.sendOtp('+989121111111', '111111');
    await n.sendOtp('+989122222222', '222222');
    await n.sendOtp('+989121111111', '333333');
    expect(n.lastOtp('+989121111111')).toBe('333333');
    expect(n.lastOtp('+989120000000')).toBeUndefined();
  });
  it('mock weather scenarios differ', async () => {
    const at = new Date();
    const [storm] = await new MockWeatherProvider('storm').hourly([
      { location: { lat: 36, lon: 51 }, at },
    ]);
    const [fair] = await new MockWeatherProvider('fair').hourly([
      { location: { lat: 36, lon: 51 }, at },
    ]);
    expect(storm!.gustKph!).toBeGreaterThan(fair!.gustKph!);
  });
  it('pmtiles reads the published catalogue from storage and validates it', async () => {
    const storage = tmpStorage();
    const tiles = new PmtilesTileProvider(storage);
    expect(await tiles.listPacks()).toEqual([]);
    const pack = {
      regionKey: 'ir-01',
      nameFa: 'گیلان',
      coverage: { kind: 'area', noteFa: 'مستطیل', sourceFa: 'OpenStreetMap' },
      bbox: [48.5, 36.5, 50.6, 38.5],
      version: '20261221-abcdef01',
      bytes: 1234,
      sha256: 'a'.repeat(64),
      minZoom: 0,
      maxZoom: 14,
      basemapBuild: '20261220',
      osmDataAt: null,
      builtAt: '2026-12-21T00:00:00.000Z',
      attribution: '© OpenStreetMap contributors',
      files: [
        {
          name: 'tiles.pmtiles',
          bytes: 1000,
          sha256: 'b'.repeat(64),
          url: '/packs/ir-01/v/tiles.pmtiles',
        },
        {
          name: 'index.sqlite',
          bytes: 234,
          sha256: 'c'.repeat(64),
          url: '/packs/ir-01/v/index.sqlite',
        },
      ],
    };
    const put = (packs: unknown[]) =>
      storage.put(
        PACK_CATALOG_KEY,
        Buffer.from(JSON.stringify({ generatedAt: '2026-12-21T00:00:00.000Z', packs })),
        'application/json',
      );
    await put([pack]);
    expect(await tiles.listPacks()).toEqual([pack]);
    await put([{ ...pack, sha256: 'nope' }]);
    await expect(tiles.listPacks()).rejects.toThrow();
  });
});

describe('provider registry', () => {
  const base = TEST_ENV;

  it('boots entirely on mocks with defaults', () => {
    const p = createProviders(
      loadConfig({ ...base, LOCAL_STORAGE_DIR: mkdtempSync(join(tmpdir(), 'r-')) }),
    );
    expect(providerNames(p)).toEqual({
      storage: 'local',
      tiles: 'mock',
      geocoding: 'mock',
      routing: 'mock',
      elevation: 'mock',
      roadAttributes: 'mock',
      weather: 'mock',
      notification: 'mock',
      payment: 'mock',
    });
  });

  it('fails fast when an unbuilt real provider is selected', () => {
    const cfg = loadConfig({
      ...base,
      NOTIFICATION_PROVIDER: 'kavenegar',
      KAVENEGAR_API_KEY: 'k',
      KAVENEGAR_OTP_TEMPLATE: 't',
    });
    expect(() => createProviders(cfg)).toThrow(ProviderNotImplementedError);
  });

  it('selects the real routing, geocoding, elevation and weather adapters by env', () => {
    const p = createProviders(
      loadConfig({
        ...base,
        ROUTING_PROVIDER: 'neshan',
        GEOCODING_PROVIDER: 'neshan',
        NESHAN_API_KEY: 'k',
        ELEVATION_PROVIDER: 'open-meteo',
        WEATHER_PROVIDER: 'open-meteo',
      }),
    );
    expect(providerNames(p)).toMatchObject({
      routing: 'neshan',
      geocoding: 'neshan',
      elevation: 'open-meteo',
      weather: 'open-meteo',
    });
  });
});

describe('config', () => {
  const base = TEST_ENV;
  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });
  it('requires keys for real providers', () => {
    expect(() => loadConfig({ ...base, GEOCODING_PROVIDER: 'neshan' })).toThrow(/NESHAN_API_KEY/);
  });
  it('refuses mock notifications in production (would log OTPs)', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/NOTIFICATION_PROVIDER/);
  });
  it('mock SMS provider refuses to construct in production even if config is bypassed', () => {
    expect(() => new MockNotificationProvider(() => {}, 'production')).toThrow(/development-only/);
  });
  it('parses booleans and flags default off', () => {
    expect(loadConfig(base).HAZARD_CHECKPOINT_ENABLED).toBe(false);
    expect(
      loadConfig({ ...base, HAZARD_CHECKPOINT_ENABLED: 'true' }).HAZARD_CHECKPOINT_ENABLED,
    ).toBe(true);
  });
});
