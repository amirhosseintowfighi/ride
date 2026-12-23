/**
 * The provider contracts against the real services: `pnpm --filter @ride/api test:live`.
 * Not part of CI: needs the network, spends quota, and Neshan needs NESHAN_API_KEY.
 */
import { describe } from 'vitest';
import {
  elevationContract,
  geocodingContract,
  routingContract,
  weatherContract,
} from './contracts';
import { OpenMeteoElevationProvider } from './elevation';
import { NeshanGeocodingProvider } from './geocoding';
import { NeshanRoutingProvider } from './routing';
import { OpenMeteoWeatherProvider } from './weather';

const base = process.env.OPEN_METEO_BASE_URL || 'https://api.open-meteo.com';
const key = process.env.NESHAN_API_KEY ?? '';

weatherContract(() => new OpenMeteoWeatherProvider(base));
elevationContract(() => new OpenMeteoElevationProvider(base));
describe.skipIf(!key)('Neshan', () => {
  routingContract(() => new NeshanRoutingProvider(key));
  geocodingContract(() => new NeshanGeocodingProvider(key), 'ماسوله');
});
