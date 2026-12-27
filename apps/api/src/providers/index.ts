import type { AppConfig } from '../config';
import type { PrismaClient } from '../generated/prisma/client';
import { MockAdsProvider, NoAdsProvider, type AdsProvider } from './ads';
import {
  MockElevationProvider,
  OpenMeteoElevationProvider,
  type ElevationProvider,
} from './elevation';
import {
  MockGeocodingProvider,
  NeshanGeocodingProvider,
  type GeocodingProvider,
} from './geocoding';
import {
  KavenegarNotificationProvider,
  MockNotificationProvider,
  type NotificationProvider,
} from './notification';
import { MockPaymentProvider, NoPaymentProvider, type PaymentProvider } from './payment';
import {
  MockRoadAttributesProvider,
  PostgisOsmRoadAttributesProvider,
  type RoadAttributesProvider,
} from './roadAttributes';
import { MockRoutingProvider, NeshanRoutingProvider, type RoutingProvider } from './routing';
import { S3StorageProvider } from './s3Storage';
import { LocalStorageProvider, type StorageProvider } from './storage';
import { MockTileProvider, PmtilesTileProvider, type TileProvider } from './tile';
import { ZarinpalPaymentProvider } from './zarinpal';
import { MockWeatherProvider, OpenMeteoWeatherProvider, type WeatherProvider } from './weather';

export interface Providers {
  tiles: TileProvider;
  geocoding: GeocodingProvider;
  routing: RoutingProvider;
  elevation: ElevationProvider;
  roadAttributes: RoadAttributesProvider;
  weather: WeatherProvider;
  notification: NotificationProvider;
  ads: AdsProvider;
  payment: PaymentProvider;
  storage: StorageProvider;
}

/** Select every provider from env. Real-but-unbuilt providers throw here, at boot, not mid-request. */
export function createProviders(
  config: AppConfig,
  log: (msg: string) => void = () => {},
  prisma?: PrismaClient,
): Providers {
  const roadAttributes = (): RoadAttributesProvider => {
    if (config.ROAD_ATTRIBUTES_PROVIDER === 'mock') return new MockRoadAttributesProvider();
    if (!prisma) throw new Error('road-attributes:postgis-osm needs the database');
    return new PostgisOsmRoadAttributesProvider(prisma);
  };
  const storage: StorageProvider =
    config.STORAGE_PROVIDER === 'local'
      ? new LocalStorageProvider(config.LOCAL_STORAGE_DIR)
      : new S3StorageProvider({
          endpoint: config.S3_ENDPOINT,
          region: config.S3_REGION,
          bucket: config.S3_BUCKET,
          accessKeyId: config.S3_ACCESS_KEY_ID,
          secretAccessKey: config.S3_SECRET_ACCESS_KEY,
        });

  return {
    storage,
    tiles:
      config.TILE_PROVIDER === 'mock' ? new MockTileProvider() : new PmtilesTileProvider(storage),
    geocoding:
      config.GEOCODING_PROVIDER === 'mock'
        ? new MockGeocodingProvider()
        : new NeshanGeocodingProvider(config.NESHAN_API_KEY),
    routing:
      config.ROUTING_PROVIDER === 'mock'
        ? new MockRoutingProvider()
        : new NeshanRoutingProvider(config.NESHAN_API_KEY),
    elevation:
      config.ELEVATION_PROVIDER === 'mock'
        ? new MockElevationProvider()
        : new OpenMeteoElevationProvider(config.OPEN_METEO_BASE_URL),
    roadAttributes: roadAttributes(),
    weather:
      config.WEATHER_PROVIDER === 'mock'
        ? new MockWeatherProvider(config.MOCK_WEATHER_SCENARIO)
        : new OpenMeteoWeatherProvider(config.OPEN_METEO_BASE_URL),
    notification:
      config.NOTIFICATION_PROVIDER === 'mock'
        ? new MockNotificationProvider(log, config.NODE_ENV)
        : new KavenegarNotificationProvider(
            config.KAVENEGAR_API_KEY,
            config.KAVENEGAR_OTP_TEMPLATE,
          ),
    payment:
      config.PAYMENT_PROVIDER === 'mock'
        ? new MockPaymentProvider()
        : config.PAYMENT_PROVIDER === 'zarinpal'
          ? new ZarinpalPaymentProvider({
              merchantId: config.ZARINPAL_MERCHANT_ID,
              accessToken: config.ZARINPAL_ACCESS_TOKEN,
              terminalId: config.ZARINPAL_TERMINAL_ID,
              webUrl: config.WEB_URL,
              sandbox: config.ZARINPAL_SANDBOX,
            })
          : new NoPaymentProvider(),
    ads: config.ADS_PROVIDER === 'mock' ? new MockAdsProvider() : new NoAdsProvider(),
  };
}

export function providerNames(p: Providers): Record<keyof Providers, string> {
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.name])) as Record<
    keyof Providers,
    string
  >;
}
