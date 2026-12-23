import { normalizeFa, type DataSource, type LatLon } from '@ride/shared';
import { haversineM } from '@ride/geo';
import { z } from 'zod';
import { ProviderHttpError } from './http';
import { neshanGet } from './neshan';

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

const searchSchema = z.object({
  items: z.array(
    z.object({
      title: z.string(),
      region: z.string().nullish(),
      type: z.string().nullish(),
      location: z.object({ x: z.number(), y: z.number() }), // x = longitude
    }),
  ),
});
const reverseSchema = z.object({
  formatted_address: z.string().nullish(),
  state: z.string().nullish(),
});
const KIND: Record<string, GeocodeResult['kind']> = {
  city: 'city',
  town: 'city',
  village: 'village',
  hamlet: 'village',
};
/** The service needs a point to search around. The middle of Iran, when we don't know the rider's. */
const IRAN_CENTRE: LatLon = { lat: 32.5, lon: 53.7 };

/** Neshan search v1 and reverse geocoding v5. */
export class NeshanGeocodingProvider implements GeocodingProvider {
  readonly name = 'neshan';
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async search({ text, near, limit = 10 }: GeocodeQuery): Promise<GeocodeResult[]> {
    const term = normalizeFa(text);
    if (!term) return [];
    const { lat, lon } = near ?? IRAN_CENTRE;
    const { items } = await neshanGet(
      'geocoding',
      '/v1/search',
      { term, lat: String(lat), lng: String(lon) },
      searchSchema,
      this.apiKey,
      this.fetchFn,
    );
    return items.slice(0, limit).map((i) => ({
      name: i.title,
      location: { lat: i.location.y, lon: i.location.x },
      kind: KIND[i.type ?? ''] ?? 'other',
      ...(i.region && { region: i.region }),
      source: 'provider',
    }));
  }

  async reverse(p: LatLon): Promise<GeocodeResult | null> {
    try {
      const a = await neshanGet(
        'geocoding',
        '/v5/reverse',
        { lat: String(p.lat), lng: String(p.lon) },
        reverseSchema,
        this.apiKey,
        this.fetchFn,
      );
      if (!a.formatted_address) return null;
      return {
        name: a.formatted_address,
        location: p,
        kind: 'address',
        ...(a.state && { region: a.state }),
        source: 'provider',
      };
    } catch (e) {
      if (e instanceof ProviderHttpError && e.status === 470) return null; // not a place it knows
      throw e;
    }
  }
}
