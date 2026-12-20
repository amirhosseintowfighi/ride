import type { LatLon } from '@ride/shared';
import { ProviderNotImplementedError } from './errors';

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

/** Open-Meteo Elevation API (Copernicus DEM GLO-90) — implemented in M3. */
export class OpenMeteoElevationProvider implements ElevationProvider {
  readonly name = 'open-meteo';
  constructor(_baseUrl: string) {
    throw new ProviderNotImplementedError('elevation:open-meteo', 'M3');
  }
  elevations(): Promise<(number | null)[]> {
    throw new ProviderNotImplementedError('elevation:open-meteo', 'M3');
  }
}
