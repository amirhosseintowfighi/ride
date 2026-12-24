import { z } from 'zod';
import { moderationSchema } from './places';

/** Riders pick by icon; the label is what they read under it. */
export const HAZARDS_FA = {
  gravel: 'شن و ریزش',
  oil: 'روغن یا لغزنده',
  construction: 'کارگاه جاده',
  animals: 'حیوان در جاده',
  closure: 'راه بسته',
  checkpoint: 'ایست بازرسی',
} as const;
export const hazardTypeSchema = z.enum([
  'gravel',
  'oil',
  'construction',
  'animals',
  'closure',
  'checkpoint',
]);
export type HazardType = z.infer<typeof hazardTypeSchema>;
/** checkpoint is behind HAZARD_CHECKPOINT_ENABLED and not shipped in v1 (D-011) */
export const SHIPPED_HAZARDS = [
  'gravel',
  'oil',
  'construction',
  'animals',
  'closure',
] as const satisfies readonly HazardType[];

const lat = z.number().min(-90).max(90);
const lon = z.number().min(-180).max(180);

/** only someone this close to a hazard can say whether it is still there */
export const HAZARD_VOTE_RADIUS_M = 1000;
export const HAZARD_VOICE_MAX_S = 15;
export const HAZARD_VOICE_MAX_BYTES = 500_000;

export const reportHazardBodySchema = z.object({
  id: z.string().uuid(),
  type: hazardTypeSchema,
  lat,
  lon,
  headingDeg: z.number().min(0).max(360).nullable().default(null),
  /** when the rider pressed the button; a report made offline arrives later */
  reportedAt: z.string().datetime(),
});
export type ReportHazardBody = z.input<typeof reportHazardBodySchema>;

export const hazardSchema = z.object({
  id: z.string().uuid(),
  type: hazardTypeSchema,
  lat,
  lon,
  headingDeg: z.number().nullable(),
  reportedAt: z.string(),
  expiresAt: z.string(),
  confirms: z.number().int(),
  denies: z.number().int(),
  mine: z.boolean(),
  myVote: z.union([z.literal(1), z.literal(-1)]).nullable(),
  /** only after a moderator has listened to it */
  audioUrl: z.string().nullable(),
});
export type Hazard = z.infer<typeof hazardSchema>;

export const hazardVoteBodySchema = z.object({
  vote: z.union([z.literal(1), z.literal(-1)]),
  lat,
  lon,
});

export const adminHazardSchema = hazardSchema.omit({ mine: true, myVote: true }).extend({
  moderation: moderationSchema,
  reporterId: z.string().uuid(),
  author: z.string().nullable(),
  live: z.boolean(),
  hasAudio: z.boolean(),
});
export type AdminHazard = z.infer<typeof adminHazardSchema>;
/** `hasAudio` as the moderator saw it: a voice note that arrived later must be heard first */
export const moderateHazardBodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  hasAudio: z.boolean(),
});

// ───────── users and audit (superadmin) ─────────

export const userStatusSchema = z.enum(['active', 'suspended', 'banned']);
export type UserStatus = z.infer<typeof userStatusSchema>;
export const USER_STATUS_FA: Record<UserStatus, string> = {
  active: 'فعال',
  suspended: 'تعلیق‌شده',
  banned: 'مسدود',
};
export const adminUserSchema = z.object({
  id: z.string().uuid(),
  phoneE164: z.string(),
  displayName: z.string().nullable(),
  role: z.enum(['rider', 'moderator', 'editor', 'superadmin']),
  status: userStatusSchema,
  statusReason: z.string().nullable(),
  createdAt: z.string(),
  hazards: z.number().int(),
  reviews: z.number().int(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;
export const userStatusBodySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('active') }),
  z.object({
    status: z.enum(['suspended', 'banned']),
    reason: z.string().trim().min(3).max(300),
  }),
]);

export const auditEntrySchema = z.object({
  id: z.string(),
  at: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  actorId: z.string().nullable(),
  actorName: z.string().nullable(),
  before: z.unknown(),
  after: z.unknown(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

// ───────── subscription ─────────

export const subscriptionSchema = z.object({
  active: z.boolean(),
  until: z.string().nullable(),
  /** null: nothing can be bought here (no price is set, or no payment provider works) */
  offer: z
    .object({
      plan: z.literal('monthly'),
      amountRial: z.number().int(),
      /** a test provider: no money moves */
      test: z.boolean(),
    })
    .nullable(),
});
export type Subscription = z.infer<typeof subscriptionSchema>;
export const checkoutSchema = z.object({ ref: z.string(), redirectUrl: z.string() });
export type Checkout = z.infer<typeof checkoutSchema>;

// ───────── ride totals and analytics ─────────

/** What a rider who agreed sends per ride. No position, no title, no speed. */
export const rideTotalsBodySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  distanceM: z.number().min(0).max(3_000_000),
  movingS: z.number().int().min(0).max(259_200),
});
export type RideTotals = z.infer<typeof rideTotalsBodySchema>;

export const analyticsSchema = z.object({
  days: z.array(
    z.object({
      day: z.string(),
      activeRiders: z.number().int(),
      newRiders: z.number().int(),
      rides: z.number().int(),
      km: z.number(),
    }),
  ),
  /** different riders in the whole period; not the sum of the days */
  activeRiders: z.number().int(),
  /** riders whose rides are in `rides` and `km` */
  sharingRiders: z.number().int(),
  routes: z.array(z.object({ id: z.string(), title: z.string(), starts: z.number().int() })),
  funnel: z.object({
    offered: z.number().int(),
    checkout: z.number().int(),
    paid: z.number().int(),
    test: z.boolean(),
  }),
  waiting: z.object({ photos: z.number(), reviews: z.number(), hazards: z.number() }),
});
export type Analytics = z.infer<typeof analyticsSchema>;
