import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';
import { TEST_ENV } from './test/helpers';

const realProviders = {
  TILE_PROVIDER: 'pmtiles',
  GEOCODING_PROVIDER: 'neshan',
  ROUTING_PROVIDER: 'neshan',
  ELEVATION_PROVIDER: 'open-meteo',
  ROAD_ATTRIBUTES_PROVIDER: 'postgis-osm',
  WEATHER_PROVIDER: 'open-meteo',
  NOTIFICATION_PROVIDER: 'kavenegar',
  NESHAN_API_KEY: 'k',
  KAVENEGAR_API_KEY: 'k',
  ADS_PROVIDER: 'none',
  PAYMENT_PROVIDER: 'none',
  JWT_SECRET: 'prod_secret_value_aaaaaaaaaaaaaaaaaaaaaa',
  OTP_PEPPER: 'prod_pepper_value_bbbbbbbbbbbbbbbbbbbbbb',
};

describe('production boot guard (D-022)', () => {
  it('accepts a fully real production config', () => {
    expect(() =>
      loadConfig({ ...TEST_ENV, NODE_ENV: 'production', ...realProviders }),
    ).not.toThrow();
  });

  it.each([
    'TILE_PROVIDER',
    'GEOCODING_PROVIDER',
    'ROUTING_PROVIDER',
    'ELEVATION_PROVIDER',
    'ROAD_ATTRIBUTES_PROVIDER',
    'WEATHER_PROVIDER',
    'NOTIFICATION_PROVIDER',
    'ADS_PROVIDER',
    'PAYMENT_PROVIDER',
  ])('refuses %s=mock in production', (key) => {
    expect(() =>
      loadConfig({ ...TEST_ENV, NODE_ENV: 'production', ...realProviders, [key]: 'mock' }),
    ).toThrow(new RegExp(key));
  });

  it('refuses the development secrets from .env.example in production', () => {
    expect(() =>
      loadConfig({
        ...TEST_ENV,
        NODE_ENV: 'production',
        ...realProviders,
        JWT_SECRET: 'jwt_dev_only_change_me_0123456789abcdef',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('refuses the web panel without a real key', () => {
    const web = {
      ...TEST_ENV,
      NODE_ENV: 'production',
      ...realProviders,
      WEB_URL: 'https://a.example',
    };
    expect(() => loadConfig(web)).toThrow(/WEB_API_KEY/);
    expect(() => loadConfig({ ...web, WEB_API_KEY: `dev_only_${'x'.repeat(32)}` })).toThrow(
      /WEB_API_KEY/,
    );
    expect(() => loadConfig({ ...web, WEB_API_KEY: 'r'.repeat(40) })).not.toThrow();
  });

  it('requires secrets of at least 32 chars and distinct', () => {
    expect(() => loadConfig({ ...TEST_ENV, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ ...TEST_ENV, OTP_PEPPER: TEST_ENV.JWT_SECRET })).toThrow(
      /OTP_PEPPER/,
    );
  });
});
