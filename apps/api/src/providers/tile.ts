import { z } from 'zod';
import { ProviderNotImplementedError } from './errors';
import type { StorageProvider } from './storage';

export const offlinePackInfoSchema = z.object({
  regionKey: z.string(),
  nameFa: z.string(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  version: z.string(),
  /** exact file size — packs are pre-built, so this is not an estimate (D-004) */
  bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  minZoom: z.number().int(),
  maxZoom: z.number().int(),
  storageKey: z.string(),
});
export type OfflinePackInfo = z.infer<typeof offlinePackInfoSchema>;

export interface TileProvider {
  readonly name: string;
  listPacks(): Promise<OfflinePackInfo[]>;
}

export const PACK_MANIFEST_KEY = 'tiles/manifest.json';

/**
 * MOCK: reads `tiles/manifest.json` from storage if present (written by the pack build script in
 * M2), otherwise returns an empty catalogue. It never invents packs or sizes.
 */
export class MockTileProvider implements TileProvider {
  readonly name = 'mock';
  constructor(private readonly storage: StorageProvider) {}

  async listPacks(): Promise<OfflinePackInfo[]> {
    const raw = await this.storage.get(PACK_MANIFEST_KEY);
    if (!raw) return [];
    return z.array(offlinePackInfoSchema).parse(JSON.parse(raw.toString('utf8')));
  }
}

/** Protomaps PMTiles packs on our own storage/CDN — implemented in M2. */
export class PmtilesTileProvider implements TileProvider {
  readonly name = 'pmtiles';
  constructor() {
    throw new ProviderNotImplementedError('tiles:pmtiles', 'M2');
  }
  listPacks(): Promise<OfflinePackInfo[]> {
    throw new ProviderNotImplementedError('tiles:pmtiles', 'M2');
  }
}
