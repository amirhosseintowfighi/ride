import type { LatLon } from '@ride/shared';
import { z } from 'zod';
import { ProviderError } from './errors';
import { getJson } from './http';

export interface ElevationProvider {
  readonly name: string;
  /** metres above sea level, same order/length as input; null where the DEM has no data */
  elevations(points: LatLon[]): Promise<(number | null)[]>;
}

/**
 * MOCK: a smooth synthetic surface (1 000–2 600 m), deterministic for tests and demos.
 * It is NOT terrain data and must never be presented as such.
 */
export class MockElevationProvider implements ElevationProvider {
  readonly name = 'mock';
  async elevations(points: LatLon[]): Promise<(number | null)[]> {
    return points.map(({ lat, lon }) =>
      Math.round(1800 + 600 * Math.sin(lat * 7) + 200 * Math.cos(lon * 11)),
    );
  }
}

const POINTS_PER_CALL = 100; // the service's own limit

/** Open-Meteo Elevation API: Copernicus DEM GLO-90, one value per ~90 m cell. */
export class OpenMeteoElevationProvider implements ElevationProvider {
  readonly name = 'open-meteo';
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async elevations(points: LatLon[]): Promise<(number | null)[]> {
    const batches: LatLon[][] = [];
    for (let i = 0; i < points.length; i += POINTS_PER_CALL)
      batches.push(points.slice(i, i + POINTS_PER_CALL));
    const answers = await Promise.all(
      batches.map(async (batch) => {
        const url = new URL('/v1/elevation', this.baseUrl);
        url.searchParams.set('latitude', batch.map((p) => coordinate(p.lat)).join(','));
        url.searchParams.set('longitude', batch.map((p) => coordinate(p.lon)).join(','));
        const { elevation } = await getJson('elevation:open-meteo', url, elevationSchema, {
          fetch: this.fetchFn,
        });
        if (elevation.length !== batch.length)
          throw new ProviderError('elevation:open-meteo', 'wrong number of values', false);
        return elevation;
      }),
    );
    return answers.flat();
  }
}

const elevationSchema = z.object({ elevation: z.array(z.number().nullable()) });
/** 5 decimals, about a metre */
const coordinate = (v: number) => String(Math.round(v * 1e5) / 1e5);
