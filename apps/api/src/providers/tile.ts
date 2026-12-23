import { packCatalogSchema, type OfflinePack } from '@ride/shared';
import { PACK_CATALOG_KEY } from '../packs/catalog';
import type { StorageProvider } from './storage';

/** Where the offline pack catalogue comes from. Files are always streamed from storage by key. */
export interface TileProvider {
  readonly name: string;
  listPacks(): Promise<OfflinePack[]>;
}

/** MOCK: a fixed list (empty by default). It never invents packs or sizes. */
export class MockTileProvider implements TileProvider {
  readonly name = 'mock';
  constructor(private readonly packs: OfflinePack[] = []) {}
  async listPacks(): Promise<OfflinePack[]> {
    return this.packs;
  }
}

/**
 * Protomaps PMTiles packs on our own storage: reads the catalogue that `pack:build` publishes
 * (`packs/catalog.json`). No catalogue yet = no packs. A corrupt catalogue throws (5xx), loudly.
 */
export class PmtilesTileProvider implements TileProvider {
  readonly name = 'pmtiles';
  constructor(private readonly storage: StorageProvider) {}
  async listPacks(): Promise<OfflinePack[]> {
    const raw = await this.storage.get(PACK_CATALOG_KEY);
    if (!raw) return [];
    return packCatalogSchema.parse(JSON.parse(raw.toString('utf8'))).packs;
  }
}
