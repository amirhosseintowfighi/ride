import { z } from 'zod';
import { openingHoursFa } from './format';
import { createPlaceBodySchema, moderationSchema, pageSchema, placePhoneSchema } from './places';
import { reviewSchema } from './routes';

/** Accounts of business owners and what they ask for (D-058). Nothing here touches a review. */

export const businessStatusSchema = z.enum(['pending', 'approved', 'rejected', 'suspended']);
export type BusinessStatus = z.infer<typeof businessStatusSchema>;
export const BUSINESS_STATUS_FA: Record<BusinessStatus, string> = {
  pending: 'در انتظار بررسی',
  approved: 'تأییدشده',
  rejected: 'ردشده',
  suspended: 'تعلیق‌شده',
};

export const businessBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  /** for our staff, never public */
  contactPhone: placePhoneSchema,
});

const placeShape = createPlaceBodySchema.shape;
/** What an owner may say about a place. No badge, no fuel types: those are ours to check (D-012). */
export const claimFieldsSchema = z.object({
  categoryKey: placeShape.categoryKey,
  name: placeShape.name,
  lat: placeShape.lat,
  lon: placeShape.lon,
  address: placeShape.address,
  phone: placeShape.phone,
  openingHours: placeShape.openingHours.refine((v) => v === null || openingHoursFa(v) !== null, {
    message: 'invalid_opening_hours',
  }),
});
export type ClaimFields = z.infer<typeof claimFieldsSchema>;
/** the same in an answer: already checked, so nothing to parse or change */
const shownFieldsSchema = z.object({
  categoryKey: z.string(),
  name: z.string(),
  lat: z.number(),
  lon: z.number(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  openingHours: z.string().nullable(),
});

export const claimProofSchema = z.enum(['phone', 'sign', 'licence']);
export type ClaimProof = z.infer<typeof claimProofSchema>;
export const CLAIM_PROOF_FA: Record<ClaimProof, string> = {
  phone: 'شماره‌ی تلفن مکان',
  sign: 'عکس تابلوی سردر',
  licence: 'عکس پروانه‌ی کسب',
};
/** How we know that the place is theirs. The two photos are sent afterwards. */
const proof = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('phone'), number: placePhoneSchema }),
  z.object({ kind: z.literal('sign') }),
  z.object({ kind: z.literal('licence') }),
]);
/** whatever else staff should know */
const evidence = z.string().trim().max(1000).default('');
export const claimBodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('existing'),
    placeId: z.string().uuid(),
    proof,
    evidence,
    /** somebody else has the place, or has asked for it: staff decide between the two */
    dispute: z.boolean().default(false),
  }),
  z.object({ kind: z.literal('new'), fields: claimFieldsSchema, proof, evidence }),
  z.object({
    kind: z.literal('edit'),
    placeId: z.string().uuid(),
    fields: claimFieldsSchema,
    evidence,
  }),
]);
export type ClaimBody = z.input<typeof claimBodySchema>;
export const claimKindSchema = z.enum(['existing', 'new', 'edit']);
export const CLAIM_KIND_FA: Record<z.infer<typeof claimKindSchema>, string> = {
  existing: 'مدیریت یک مکان',
  new: 'مکان تازه',
  edit: 'تغییر مشخصات',
};

/** `evidence`: only staff see it, and it is deleted with the decision. `place`: meant for the public page. */
export const claimPhotoPurposeSchema = z.enum(['evidence', 'place']);
export type ClaimPhotoPurpose = z.infer<typeof claimPhotoPurposeSchema>;
export const MAX_CLAIM_PHOTOS = 6;

const claimBase = {
  id: z.string().uuid(),
  kind: claimKindSchema,
  placeId: z.string().uuid().nullable(),
  placeName: z.string(),
  fields: shownFieldsSchema.nullable(),
  /** null: a change to an own place, or from before we asked for it */
  proof: claimProofSchema.nullable(),
  dispute: z.boolean(),
  evidence: z.string(),
  status: moderationSchema,
  reason: z.string().nullable(),
  createdAt: z.string(),
  photos: z.array(z.object({ id: z.string().uuid(), purpose: claimPhotoPurposeSchema })),
};
export const placeClaimSchema = z.object(claimBase);
export type PlaceClaim = z.infer<typeof placeClaimSchema>;

export const businessPlaceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  categoryFa: z.string(),
});
export const businessAccountSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  contactPhone: z.string(),
  status: businessStatusSchema,
  statusReason: z.string().nullable(),
});
export type BusinessAccount = z.infer<typeof businessAccountSchema>;
/** null = this rider has no business */
export const myBusinessSchema = z.object({
  business: businessAccountSchema
    .extend({ places: z.array(businessPlaceSchema), claims: z.array(placeClaimSchema) })
    .nullable(),
});
export type MyBusiness = z.infer<typeof myBusinessSchema>;

export const replyBodySchema = z.object({ text: z.string().trim().min(2).max(500) });
export const ownReplySchema = z.object({
  text: z.string(),
  moderation: moderationSchema,
  rejectReason: z.string().nullable(),
});
/** Approved reviews of a place of theirs, with their own answers in whatever state. */
export const businessReviewsSchema = z.array(
  reviewSchema.omit({ reply: true }).extend({ ownReply: ownReplySchema.nullable() }),
);
export type BusinessReviews = z.infer<typeof businessReviewsSchema>;

// ───────── staff ─────────

export const adminBusinessSchema = businessAccountSchema.extend({
  createdAt: z.string(),
  places: z.array(z.object({ id: z.string().uuid(), name: z.string() })),
  openClaims: z.number().int(),
});
export type AdminBusiness = z.infer<typeof adminBusinessSchema>;
const reason = z.string().trim().min(3).max(300);
export const businessStatusBodySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('approved') }),
  z.object({ status: z.enum(['rejected', 'suspended']), reason }),
]);

export const adminClaimSchema = z.object({
  ...claimBase,
  /** changes when a photo is added: a decision counts only for what was on the screen */
  version: z.string(),
  business: businessAccountSchema.pick({
    id: true,
    name: true,
    contactPhone: true,
    status: true,
  }),
  /** the place as it is now */
  current: shownFieldsSchema.nullable(),
  /** somebody else manages it already */
  heldBy: z.string().nullable(),
  /** other open requests for the same place */
  rivals: z.number().int(),
  /** for proof = phone */
  phoneCheck: z
    .object({
      number: z.string(),
      /** compared with the number we have for the place, which everybody can read */
      place: z.enum(['same', 'different', 'none']),
      /** they signed in with it, so it is theirs */
      signedIn: z.boolean(),
    })
    .nullable(),
  /** for a new place: what we already have within 200 m */
  nearby: z.array(z.object({ id: z.string().uuid(), name: z.string(), distanceM: z.number() })),
});
export type AdminClaim = z.infer<typeof adminClaimSchema>;
export const decideClaimBodySchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approved'), version: z.string() }),
  z.object({ decision: z.literal('rejected'), version: z.string(), reason }),
]);

export const adminReplySchema = z.object({
  id: z.string().uuid(),
  text: z.string(),
  moderation: moderationSchema,
  rejectReason: z.string().nullable(),
  version: z.string(),
  placeId: z.string().uuid(),
  placeName: z.string(),
  businessName: z.string(),
  review: z.object({ stars: z.number(), text: z.string().nullable() }),
});
export type AdminReply = z.infer<typeof adminReplySchema>;
export const adminBusinessPageSchema = pageSchema(adminBusinessSchema);
export const adminClaimPageSchema = pageSchema(adminClaimSchema);
export const adminReplyPageSchema = pageSchema(adminReplySchema);
