import { z } from 'zod';
import { normalizeFa } from './text';

export const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);

/** Files every offline pack ships (D-035). */
export const PACK_FILE_NAMES = ['tiles.pmtiles', 'index.sqlite'] as const;
export const packFileNameSchema = z.enum(PACK_FILE_NAMES);

export const packFileSchema = z.object({
  name: packFileNameSchema,
  /** exact size of the built file — never an estimate (D-004) */
  bytes: z.number().int().positive(),
  sha256: sha256Schema,
  /** relative to the API base URL; supports HTTP Range for resumable downloads */
  url: z.string(),
});

/** What a pack really covers and where its data comes from. Shown before every download. */
export const packCoverageSchema = z.object({
  /** province = cut along the OSM boundary; area = a rectangle that follows no boundary */
  kind: z.enum(['province', 'area']),
  noteFa: z.string().min(1),
  sourceFa: z.string().min(1),
});
export type PackCoverage = z.infer<typeof packCoverageSchema>;

export const offlinePackSchema = z.object({
  regionKey: z.string(),
  nameFa: z.string(),
  coverage: packCoverageSchema,
  /** [minLon, minLat, maxLon, maxLat] */
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  version: z.string(),
  /** sum of the files' bytes */
  bytes: z.number().int().positive(),
  /** sha256 over the sorted "<sha256>  <name>" lines of the files: one id for the whole version */
  sha256: sha256Schema,
  minZoom: z.number().int().min(0),
  maxZoom: z.number().int().max(15),
  basemapBuild: z.string().nullable(),
  osmDataAt: z.iso.datetime().nullable(),
  builtAt: z.iso.datetime(),
  attribution: z.string(),
  files: z.array(packFileSchema).min(1),
});
export type OfflinePack = z.infer<typeof offlinePackSchema>;

export const packCatalogSchema = z.object({
  generatedAt: z.iso.datetime(),
  packs: z.array(offlinePackSchema),
});
export type PackCatalog = z.infer<typeof packCatalogSchema>;

/** Version of the index.sqlite layout; bump when columns change so old app builds can refuse. */
export const PACK_INDEX_SCHEMA_VERSION = 3;
/** v3 only dropped a column (`premium`), so a map downloaded before it still opens */
export const READABLE_PACK_INDEX_VERSIONS = [2, 3];

/** What was typed, as normalised words. The web's `search_words` in SQL splits names the same way. */
export const searchWords = (input: string): string[] =>
  normalizeFa(input)
    .replace(/["*^():{}[\]\\+\-.,،؛;!?؟/«»]/g, ' ')
    .split(' ')
    .filter(Boolean);

/**
 * Turn what a rider typed into an FTS5 MATCH expression for the pack index: the same
 * `normalizeFa` the builder used, every word a prefix ("ماسو" finds «ماسوله»), all words required.
 * Returns null when nothing searchable is left.
 */
export function ftsPrefixQuery(input: string): string | null {
  const words = searchWords(input);
  return words.length ? words.map((w) => `"${w}"*`).join(' ') : null;
}
