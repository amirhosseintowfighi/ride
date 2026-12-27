import { z } from 'zod';
import { sponsoredMarkSchema } from './ads';
import { toLatinDigits } from './digits';
import { dataSourceSchema, IRAN_BBOX } from './geo';

/** Average of the approved reviews; null = nobody has rated it yet, never a made-up number. */
export const ratingSchema = z
  .object({ avg: z.number().min(1).max(5), count: z.number().int().min(1) })
  .nullable();
export type Rating = z.infer<typeof ratingSchema>;

export const moderationSchema = z.enum(['pending', 'approved', 'rejected']);
/** matches the Prisma FuelType enum: regular = بنزین معمولی, super = بنزین سوپر */
export const fuelTypeSchema = z.enum(['regular', 'super', 'cng', 'diesel']);

export const placeCategorySchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/),
  nameFa: z.string().trim().min(1).max(40),
  icon: z.string().trim().min(1).max(40),
  order: z.number().int().min(0).max(999),
});
export type PlaceCategory = z.infer<typeof placeCategorySchema>;
export const updatePlaceCategoryBodySchema = placeCategorySchema.omit({ key: true }).partial();

// catches swapped lat/lon and typos; not a border test
const lat = z.number().min(IRAN_BBOX.minLat).max(IRAN_BBOX.maxLat);
const lon = z.number().min(IRAN_BBOX.minLon).max(IRAN_BBOX.maxLon);

/** Accepts Persian/Arabic digits; keeps only what a dialler understands. */
export const placePhoneSchema = z
  .string()
  .transform((v) => toLatinDigits(v).trim())
  .pipe(z.string().regex(/^\+?[0-9][0-9 -]{3,18}[0-9]$/, 'invalid_phone'));

const placeFields = {
  categoryKey: placeCategorySchema.shape.key,
  name: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120).nullable(),
  lat,
  lon,
  address: z.string().trim().min(1).max(300).nullable(),
  phone: placePhoneSchema.nullable(),
  /** OSM opening_hours syntax, e.g. "Mo-Su 07:00-22:00"; stored verbatim */
  openingHours: z.string().trim().min(1).max(200).nullable(),
  priceRange: z.number().int().min(1).max(4).nullable(),
  /** we were there: the «تست‌شده» badge. Editorial, never for sale (ads and sponsors: `ads.ts`) */
  verified: z.boolean(),
  /** INTERNAL: never sent to riders. Required when verified is true. */
  testedNote: z.string().trim().min(1).max(2000).nullable(),
  /** fuel category only; only what an admin verified (D-012). Empty = unknown. Never prices. */
  fuelTypes: z.array(fuelTypeSchema).max(4),
};

const verifiedNeedsNote = (p: { verified?: boolean; testedNote?: string | null }) =>
  !p.verified || !!p.testedNote?.trim();
const verifiedNoteIssue = { path: ['testedNote'], message: 'verified_requires_tested_note' };

export const createPlaceBodySchema = z
  .object({
    ...placeFields,
    nameEn: placeFields.nameEn.default(null),
    address: placeFields.address.default(null),
    phone: placeFields.phone.default(null),
    openingHours: placeFields.openingHours.default(null),
    priceRange: placeFields.priceRange.default(null),
    verified: placeFields.verified.default(false),
    testedNote: placeFields.testedNote.default(null),
    fuelTypes: placeFields.fuelTypes.default([]),
  })
  .refine(verifiedNeedsNote, verifiedNoteIssue);
export type CreatePlaceBody = z.infer<typeof createPlaceBodySchema>;

/** The verified/testedNote rule is re-checked on the merged row on the server (and by a DB CHECK). */
export const updatePlaceBodySchema = z.object(placeFields).partial();
export type UpdatePlaceBody = z.infer<typeof updatePlaceBodySchema>;
export { verifiedNeedsNote };

export const placePhotoPublicSchema = z.object({
  id: z.string().uuid(),
  caption: z.string().nullable(),
  /** null until the thumbnail job ran */
  thumbUrl: z.string().nullable(),
  mediumUrl: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});

const placeBase = {
  id: z.string().uuid(),
  categoryKey: z.string(),
  name: z.string(),
  nameEn: z.string().nullable(),
  lat: z.number(),
  lon: z.number(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  openingHours: z.string().nullable(),
  priceRange: z.number().int().nullable(),
  verified: z.boolean(),
  /** `seed` / `osm` rows are shown with a badge in the apps */
  source: dataSourceSchema,
  osmId: z.string().nullable(),
  fuelTypes: z.array(fuelTypeSchema),
  updatedAt: z.string(),
};

/** What riders get: approved photos only, no tested note. */
export const placeSchema = z.object({
  ...placeBase,
  photos: z.array(placePhotoPublicSchema),
  rating: ratingSchema,
  /** paid; always shown with its marker, and never a reason to rank higher */
  sponsored: sponsoredMarkSchema.nullable(),
  /** an owner looks after it, so its calls are counted for them */
  managed: z.boolean().default(false),
});
export type Place = z.infer<typeof placeSchema>;

export type Moderation = z.infer<typeof moderationSchema>;

export const adminPlacePhotoSchema = placePhotoPublicSchema.extend({
  moderation: moderationSchema,
  rejectReason: z.string().nullable(),
  originalUrl: z.string(),
  createdAt: z.string(),
});
export type AdminPlacePhoto = z.infer<typeof adminPlacePhotoSchema>;

export const adminPlaceSchema = z.object({
  ...placeBase,
  testedNote: z.string().nullable(),
  photos: z.array(adminPlacePhotoSchema),
  createdAt: z.string(),
});
export type AdminPlace = z.infer<typeof adminPlaceSchema>;

export const placeListQuerySchema = z.object({
  /** "minLon,minLat,maxLon,maxLat" */
  bbox: z
    .string()
    .transform((v) => v.split(',').map(Number))
    .pipe(z.tuple([z.number(), z.number(), z.number(), z.number()]))
    .refine(
      ([a, b, c, d]) => a < c && b < d && c - a <= 5 && d - b <= 5,
      'bbox_invalid_or_too_large',
    ),
  /** comma-separated category keys */
  category: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const adminPlaceListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  });

export const moderatePhotoBodySchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approved') }),
  z.object({ decision: z.literal('rejected'), reason: z.string().trim().min(3).max(300) }),
]);
