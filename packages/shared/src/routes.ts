import { z } from 'zod';
import { toPersianDigits } from './digits';
import { dataSourceSchema, IRAN_BBOX } from './geo';
import { moderationSchema, placePhotoPublicSchema, ratingSchema } from './places';

export const ROUTE_TAGS_FA = {
  mountain: 'کوهستانی',
  forest: 'جنگلی',
  sea: 'ساحلی',
  desert: 'کویری',
  curves: 'پرپیچ',
  history: 'تاریخی',
  offroad: 'خاکی',
} as const;
export type RouteTag = keyof typeof ROUTE_TAGS_FA;
const keys = <T extends object>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const routeTagSchema = z.enum(keys(ROUTE_TAGS_FA));

export const SEASONS_FA = {
  spring: 'بهار',
  summer: 'تابستان',
  autumn: 'پاییز',
  winter: 'زمستان',
} as const;
export const seasonSchema = z.enum(keys(SEASONS_FA));

export const routeStatusSchema = z.enum(['draft', 'published', 'archived']);
export type RouteStatus = z.infer<typeof routeStatusSchema>;

export const MAX_ROUTE_POINTS = 20_000;
/** [lon, lat], like GeoJSON; the box catches swapped numbers, it is not a border test */
const point = z.tuple([
  z.number().min(IRAN_BBOX.minLon).max(IRAN_BBOX.maxLon),
  z.number().min(IRAN_BBOX.minLat).max(IRAN_BBOX.maxLat),
]);
export const routeLineSchema = z.array(point).min(2).max(MAX_ROUTE_POINTS);

const factor = z.object({
  key: z.string(),
  value: z.number().nullable(),
  sub: z.number().nullable(),
  weight: z.number(),
});

const summaryFields = {
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  tags: z.array(routeTagSchema),
  seasons: z.array(seasonSchema),
  source: dataSourceSchema,
  distanceM: z.number().nullable(),
  /** heights are null when no real height data was available */
  elevGainM: z.number().nullable(),
  maxAltitudeM: z.number().nullable(),
  /** 1–10. `difficultyOverride` was set by hand and wins over the computed one. */
  difficultyAuto: z.number().nullable(),
  difficultyOverride: z.number().nullable(),
  rating: ratingSchema,
  coverUrl: z.string().nullable(),
};
export const curatedRouteSummarySchema = z.object(summaryFields);
export type CuratedRouteSummary = z.infer<typeof curatedRouteSummarySchema>;

export const curatedRouteSchema = z.object({
  ...summaryFields,
  minAltitudeM: z.number().nullable(),
  difficultyBreakdown: z.array(factor),
  line: z.array(z.tuple([z.number(), z.number()])),
  photos: z.array(placePhotoPublicSchema),
});
export type CuratedRoute = z.infer<typeof curatedRouteSchema>;

export const adminRouteSchema = curatedRouteSchema.extend({
  status: routeStatusSchema,
  publishedAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type AdminRoute = z.infer<typeof adminRouteSchema>;
export const adminRouteSummarySchema = curatedRouteSummarySchema.extend({
  status: routeStatusSchema,
});
export type AdminRouteSummary = z.infer<typeof adminRouteSummarySchema>;

export const updateRouteBodySchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    summary: z.string().trim().min(1).max(600).nullable(),
    tags: z.array(routeTagSchema).max(7),
    seasons: z.array(seasonSchema).max(4),
    difficultyOverride: z.number().min(1).max(10).multipleOf(0.5).nullable(),
    line: routeLineSchema,
  })
  .partial();
export type UpdateRouteBody = z.infer<typeof updateRouteBodySchema>;

export const createRouteBodySchema = updateRouteBodySchema.required({ title: true }).extend({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .min(3)
    .max(60),
});
export type CreateRouteBody = z.infer<typeof createRouteBodySchema>;

export const reviewKindSchema = z.enum(['routes', 'places']);
export type ReviewKind = z.infer<typeof reviewKindSchema>;

export const reviewBodySchema = z.object({
  stars: z.number().int().min(1).max(5),
  text: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((t) => t || null),
});
export type ReviewBody = z.input<typeof reviewBodySchema>;

const reviewFields = {
  id: z.string().uuid(),
  stars: z.number().int(),
  text: z.string().nullable(),
  photoUrl: z.string().nullable(),
  createdAt: z.string(),
};
/** `author` is the display name; null = the rider hasn't chosen one. Never a phone number. */
export const reviewSchema = z.object({
  ...reviewFields,
  author: z.string().nullable(),
  /** the owner of the place answers, after moderation; it changes nothing about the review */
  reply: z.object({ text: z.string() }).nullable().default(null),
});
export type Review = z.infer<typeof reviewSchema>;

export const reviewListSchema = z.object({ rating: ratingSchema, items: z.array(reviewSchema) });
export type ReviewList = z.infer<typeof reviewListSchema>;

/** What a rider sees of their own review, also while it waits or after it was refused. */
export const myReviewSchema = z.object({
  ...reviewFields,
  moderation: moderationSchema,
  rejectReason: z.string().nullable(),
});
export type MyReview = z.infer<typeof myReviewSchema>;

export const adminReviewSchema = reviewSchema.omit({ reply: true }).extend({
  kind: reviewKindSchema,
  subjectId: z.string().uuid(),
  subjectName: z.string(),
  moderation: moderationSchema,
  rejectReason: z.string().nullable(),
  /** changes with every edit: a decision is only valid for the version the moderator read */
  version: z.string(),
});
export type AdminReview = z.infer<typeof adminReviewSchema>;

export const moderateReviewBodySchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approved'), version: z.string() }),
  z.object({
    decision: z.literal('rejected'),
    version: z.string(),
    reason: z.string().trim().min(3).max(300),
  }),
]);

/** The planner takes at most 10 points, so a curated route goes in as evenly spaced ones. */
export function routeWaypoints(
  line: readonly (readonly [number, number])[],
  max = 10,
): { lat: number; lon: number }[] {
  const n = Math.min(max, line.length);
  const at = [0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const k = Math.cos((a[1] * Math.PI) / 180);
    at.push(at[i - 1]! + Math.hypot((b[0] - a[0]) * k, b[1] - a[1]));
  }
  const total = at.at(-1)!;
  const picked = new Set<number>();
  let j = 0;
  for (let i = 0; i < n; i++) {
    const want = (total * i) / (n - 1);
    while (j < line.length - 1 && at[j]! < want - 1e-9) j++;
    picked.add(i === n - 1 ? line.length - 1 : j);
  }
  return [...picked].map((i) => ({ lon: line[i]![0], lat: line[i]![1] }));
}

/** The same with names, as the points of a new trip. */
export function routePoints(line: readonly (readonly [number, number])[]) {
  const points = routeWaypoints(line);
  return points.map((p, i) => ({
    ...p,
    name:
      i === 0
        ? 'شروع مسیر'
        : i === points.length - 1
          ? 'پایان مسیر'
          : `نقطه‌ی ${toPersianDigits(i + 1)}`,
  }));
}
