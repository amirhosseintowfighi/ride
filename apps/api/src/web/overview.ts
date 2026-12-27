import { z } from 'zod';
import type { StorageProvider } from '../providers/storage';

/** The whole country at low zoom, under the province packs of the web map. */
export const OVERVIEW_KEY = 'basemap/overview.json';
export const overviewFileKey = (version: string) => `basemap/overview-${version}.pmtiles`;

const aboutSchema = z.object({
  version: z.string().regex(/^[0-9a-z-]+$/),
  bytes: z.number().int().positive(),
  maxZoom: z.number().int(),
});
export type OverviewFile = z.infer<typeof aboutSchema>;

export async function readOverview(storage: StorageProvider): Promise<OverviewFile | null> {
  const raw = await storage.get(OVERVIEW_KEY);
  return raw && aboutSchema.parse(JSON.parse(raw.toString('utf8')));
}
