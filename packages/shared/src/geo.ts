import { z } from 'zod';

export const latLonSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type LatLon = z.infer<typeof latLonSchema>;

/** Rough bounding box of Iran, used to reject obviously wrong coordinates in inputs. */
export const IRAN_BBOX = { minLat: 24.8, maxLat: 39.8, minLon: 44.0, maxLon: 63.4 } as const;

export function isInIranBbox(p: LatLon): boolean {
  return (
    p.lat >= IRAN_BBOX.minLat &&
    p.lat <= IRAN_BBOX.maxLat &&
    p.lon >= IRAN_BBOX.minLon &&
    p.lon <= IRAN_BBOX.maxLon
  );
}

/** Data provenance carried by every Place/Route/FuelStation (PLAN §1.3). */
export const dataSourceSchema = z.enum(['seed', 'osm', 'admin', 'user', 'mock']);
export type DataSource = z.infer<typeof dataSourceSchema>;
