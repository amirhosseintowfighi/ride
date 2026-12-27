import { z } from 'zod';
import { sponsoredMarkSchema } from './ads';
import { placeCategorySchema } from './places';

/** Calls that only the public web makes (D-058). */

export const searchQuerySchema = z.object({ q: z.string().trim().min(1).max(80) });

const hit = { id: z.string(), name: z.string(), lat: z.number(), lon: z.number() };
export const searchHitSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('place'),
    ...hit,
    category: z.string(),
    verified: z.boolean(),
    /** shown next to the name; the order knows nothing of it */
    sponsored: sponsoredMarkSchema.nullable(),
  }),
  z.object({
    kind: z.literal('settlement'),
    ...hit,
    settlement: z.enum(['city', 'town', 'village', 'hamlet']),
  }),
]);
export type SearchHit = z.infer<typeof searchHitSchema>;
export const searchAnswerSchema = z.object({
  routes: z.array(z.object({ slug: z.string(), title: z.string() })),
  hits: z.array(searchHitSchema),
});
export type SearchAnswer = z.infer<typeof searchAnswerSchema>;

/** What a dot on the map needs, for an area of any size. */
export const mapPlacesQuerySchema = z.object({
  /** "minLon,minLat,maxLon,maxLat" */
  bbox: z
    .string()
    .transform((v) => v.split(',').map(Number))
    .pipe(z.tuple([z.number(), z.number(), z.number(), z.number()]))
    .refine(([a, b, c, d]) => a < c && b < d, 'bbox_invalid'),
  category: placeCategorySchema.shape.key.optional(),
});
export const mapPlacesSchema = z.object({
  /** there are more than fit: the map asks to come closer */
  more: z.boolean(),
  places: z.array(
    z.object({ ...hit, category: z.string(), verified: z.boolean(), sponsored: z.boolean() }),
  ),
});
export type MapPlaces = z.infer<typeof mapPlacesSchema>;

export const sitemapSchema = z.object({
  places: z.array(z.object({ id: z.string(), updatedAt: z.string() })),
  routes: z.array(z.object({ slug: z.string(), updatedAt: z.string() })),
});
export type SitemapEntries = z.infer<typeof sitemapSchema>;

/** The small map of the whole country under the packs; null = nobody has built it here. */
export const overviewSchema = z.object({
  map: z.object({ url: z.string(), maxZoom: z.number().int() }).nullable(),
});
export type Overview = z.infer<typeof overviewSchema>['map'];
