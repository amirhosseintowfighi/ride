import type { DataSource, LatLon } from '@ride/shared';
import { ProviderNotImplementedError } from './errors';

/** OSM-style classes; `unknown` is a valid, honest answer. */
export type HighwayClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'unclassified'
  | 'residential'
  | 'track'
  | 'unknown';
export type Surface = 'paved' | 'unpaved' | 'unknown';

export interface RoadSegmentAttributes {
  /** index range [from, to) into the queried geometry */
  fromIndex: number;
  toIndex: number;
  highway: HighwayClass;
  surface: Surface;
  source: DataSource;
}

export interface RoadAttributesProvider {
  readonly name: string;
  /** Classify a route geometry. Segments are contiguous and cover the whole line. */
  attributesAlong(geometry: LatLon[]): Promise<RoadSegmentAttributes[]>;
}

/** MOCK: reports every segment as `unknown` — the honest answer when we have no data. */
export class MockRoadAttributesProvider implements RoadAttributesProvider {
  readonly name = 'mock';
  async attributesAlong(geometry: LatLon[]): Promise<RoadSegmentAttributes[]> {
    if (geometry.length < 2) return [];
    return [
      {
        fromIndex: 0,
        toIndex: geometry.length - 1,
        highway: 'unknown',
        surface: 'unknown',
        source: 'mock',
      },
    ];
  }
}

/** Map-matching against the imported OSM road table in PostGIS — implemented in M3. */
export class PostgisOsmRoadAttributesProvider implements RoadAttributesProvider {
  readonly name = 'postgis-osm';
  constructor() {
    throw new ProviderNotImplementedError('road-attributes:postgis-osm', 'M3');
  }
  attributesAlong(): Promise<RoadSegmentAttributes[]> {
    throw new ProviderNotImplementedError('road-attributes:postgis-osm', 'M3');
  }
}
