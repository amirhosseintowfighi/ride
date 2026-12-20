import { normalizeFa, type DataSource, type LatLon } from '@ride/shared';
import { haversineM } from '@ride/geo';
import { ProviderNotImplementedError } from './errors';

export interface GeocodeResult {
  name: string;
  location: LatLon;
  kind: 'city' | 'village' | 'poi' | 'road' | 'address' | 'other';
  /** province / county text when the provider gives it */
  region?: string;
  source: DataSource | 'provider';
}

export interface GeocodeQuery {
  text: string;
  near?: LatLon;
  limit?: number;
}

export interface GeocodingProvider {
  readonly name: string;
  search(q: GeocodeQuery): Promise<GeocodeResult[]>;
  reverse(p: LatLon): Promise<GeocodeResult | null>;
}

/**
 * MOCK ONLY. A handful of well-known settlements with *approximate city-centre* coordinates, so
 * the app can be demoed without a key. Marked source "mock"; never shown as real search results
 * in production (mock providers are only selectable by env var).
 */
export const MOCK_GAZETTEER: readonly GeocodeResult[] = [
  {
    name: 'تهران',
    location: { lat: 35.6892, lon: 51.389 },
    kind: 'city',
    region: 'تهران',
    source: 'mock',
  },
  {
    name: 'کرج',
    location: { lat: 35.84, lon: 50.9391 },
    kind: 'city',
    region: 'البرز',
    source: 'mock',
  },
  {
    name: 'چالوس',
    location: { lat: 36.655, lon: 51.4204 },
    kind: 'city',
    region: 'مازندران',
    source: 'mock',
  },
  {
    name: 'رامسر',
    location: { lat: 36.9031, lon: 50.6583 },
    kind: 'city',
    region: 'مازندران',
    source: 'mock',
  },
  {
    name: 'رشت',
    location: { lat: 37.2808, lon: 49.5832 },
    kind: 'city',
    region: 'گیلان',
    source: 'mock',
  },
  {
    name: 'ماسوله',
    location: { lat: 37.1546, lon: 48.9867 },
    kind: 'village',
    region: 'گیلان',
    source: 'mock',
  },
];

export class MockGeocodingProvider implements GeocodingProvider {
  readonly name = 'mock';
  constructor(private readonly entries: readonly GeocodeResult[] = MOCK_GAZETTEER) {}

  async search({ text, near, limit = 10 }: GeocodeQuery): Promise<GeocodeResult[]> {
    const q = normalizeFa(text);
    if (!q) return [];
    const hits = this.entries.filter((e) => normalizeFa(e.name).includes(q));
    if (near) hits.sort((a, b) => haversineM(near, a.location) - haversineM(near, b.location));
    return hits.slice(0, limit);
  }

  async reverse(p: LatLon): Promise<GeocodeResult | null> {
    let best: GeocodeResult | null = null;
    let bestD = Infinity;
    for (const e of this.entries) {
      const d = haversineM(p, e.location);
      if (d < bestD) [best, bestD] = [e, d];
    }
    // Only answer when reasonably close; otherwise an honest "unknown".
    return bestD <= 20_000 ? best : null;
  }
}

export class NeshanGeocodingProvider implements GeocodingProvider {
  readonly name = 'neshan';
  constructor(_apiKey: string) {
    throw new ProviderNotImplementedError('geocoding:neshan', 'M2');
  }
  search(): Promise<GeocodeResult[]> {
    throw new ProviderNotImplementedError('geocoding:neshan', 'M2');
  }
  reverse(): Promise<GeocodeResult | null> {
    throw new ProviderNotImplementedError('geocoding:neshan', 'M2');
  }
}
