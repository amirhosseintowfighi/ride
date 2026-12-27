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

  it('zarinpal needs its keys, and stays out of production until it was tried live', () => {
    const pay = {
      ...TEST_ENV,
      PAYMENT_PROVIDER: 'zarinpal',
      ZARINPAL_MERCHANT_ID: 'm',
      WEB_URL: 'https://a.example',
      WEB_API_KEY: 'r'.repeat(40),
    };
    expect(loadConfig(pay).ZARINPAL_SANDBOX).toBe(true);
    expect(() => loadConfig({ ...pay, ZARINPAL_MERCHANT_ID: '' })).toThrow(/MERCHANT_ID/);
    expect(() => loadConfig({ ...pay, WEB_URL: '' })).toThrow(/WEB_URL/);
    const live = { ...pay, ZARINPAL_SANDBOX: 'false' };
    expect(() => loadConfig(live)).toThrow(/ACCESS_TOKEN[^]*TERMINAL_ID/);
    const full = { ...live, ZARINPAL_ACCESS_TOKEN: 't', ZARINPAL_TERMINAL_ID: '1' };
    expect(loadConfig(full).ZARINPAL_SANDBOX).toBe(false);
    for (const e of [pay, full])
      expect(() =>
        loadConfig({
          ...e,
          NODE_ENV: 'production',
          ...realProviders,
          PAYMENT_PROVIDER: 'zarinpal',
        }),
      ).toThrow(/PAYMENT_PROVIDER: zarinpal has not been tested/);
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
