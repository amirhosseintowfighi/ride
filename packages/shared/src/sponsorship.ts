import { z } from 'zod';
import { sponsorshipBodySchema } from './ads';
import { limitsSchema, type Limits } from './limits';
import { pageSchema } from './places';

/** Selling the «سپانسری» mark: packages, campaigns, payment, caps and what owners get to see (W4). */

const day = z.iso.date();
export const addDays = (isoDay: string, n: number) =>
  new Date(Date.parse(isoDay) + n * 86_400_000).toISOString().slice(0, 10);

/** Where the mark is shown. One choice today: it always goes with the place. */
export const PLACEMENTS_FA = { results: 'نقشه، جست‌وجو و صفحه‌ی مکان' } as const;
export const placementSchema = z.enum(['results']);

export const packageBodySchema = z.object({
  name: z.string().trim().min(2).max(60),
  placement: placementSchema.default('results'),
  days: z.number().int().min(1).max(365),
  priceToman: z.number().int().min(1000).max(1_000_000_000),
  /** off = not for sale; campaigns already bought go on */
  active: z.boolean(),
  /** shown as a launch price: it may go up later */
  launch: z.boolean().default(false),
});
export const packageSchema = packageBodySchema.extend({ id: z.string().uuid() });
export type SponsorshipPackage = z.infer<typeof packageSchema>;

export const campaignStatusSchema = z.enum([
  'draft',
  'pending_review',
  'active',
  'paused',
  'ended',
  'rejected',
]);
export type CampaignStatus = z.infer<typeof campaignStatusSchema>;
export const CAMPAIGN_STATUS_FA: Record<CampaignStatus, string> = {
  draft: 'پیش‌نویس',
  pending_review: 'در انتظار بررسی',
  active: 'فعال',
  paused: 'متوقف',
  ended: 'تمام‌شده',
  rejected: 'ردشده',
};

/** a campaign can be bought this long before it starts */
export const MAX_DAYS_AHEAD = 90;
export const campaignBodySchema = z.object({
  placeId: z.string().uuid(),
  packageId: z.string().uuid(),
  label: sponsorshipBodySchema.shape.label,
  startsOn: day,
});
export type CampaignBody = z.infer<typeof campaignBodySchema>;

const statCounts = {
  /** its mark was shown in results */
  views: z.number().int(),
  opens: z.number().int(),
  calls: z.number().int(),
  directions: z.number().int(),
};
export const placeStatsSchema = z.array(z.object({ day, ...statCounts }));
export type PlaceStats = z.infer<typeof placeStatsSchema>;
export const STAT_FA = {
  views: 'دیده‌شدن با نشان',
  opens: 'باز شدن صفحه',
  calls: 'زدن تماس',
  directions: 'زدن مسیر',
} as const;

const campaignBase = {
  id: z.string().uuid(),
  placeId: z.string().uuid().nullable(),
  placeName: z.string(),
  label: z.string(),
  /** null: set by staff, not bought */
  packageName: z.string().nullable(),
  days: z.number().int(),
  priceToman: z.number().int().nullable(),
  startsOn: day,
  endsOn: day,
  status: campaignStatusSchema,
  reason: z.string().nullable(),
  /** `sample`: the mock provider, no money moved */
  paid: z.object({ at: z.string(), sample: z.boolean() }).nullable(),
};
export const campaignSchema = z.object({ ...campaignBase, ...statCounts });
export type Campaign = z.infer<typeof campaignSchema>;

export const mySponsorshipSchema = z.object({
  /** PAYMENT_PROVIDER; none = nothing can be bought now */
  payment: z.enum(['mock', 'none']),
  packages: z.array(packageSchema),
  campaigns: z.array(campaignSchema),
});
export type MySponsorship = z.infer<typeof mySponsorshipSchema>;

export const paymentSchema = z.object({
  id: z.string().uuid(),
  campaignId: z.string().uuid(),
  placeName: z.string(),
  packageName: z.string(),
  amountToman: z.number().int(),
  sample: z.boolean(),
  status: z.enum(['pending', 'paid', 'failed']),
});
export type Payment = z.infer<typeof paymentSchema>;

// ───────── staff ─────────

export const adminCampaignSchema = z.object({
  ...campaignBase,
  views: statCounts.views,
  clicks: z.number().int(),
  business: z.object({ id: z.string().uuid(), name: z.string() }).nullable(),
  createdAt: z.string(),
});
export type AdminCampaign = z.infer<typeof adminCampaignSchema>;
export const adminCampaignPageSchema = pageSchema(adminCampaignSchema);

const reason = z.string().trim().min(3).max(300);
export const campaignActionBodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['approve', 'resume']) }),
  z.object({ action: z.enum(['reject', 'pause', 'stop']), reason }),
]);
export type CampaignAction = z.infer<typeof campaignActionBodySchema>['action'];

export const adminSponsorshipSchema = z.object({
  payment: z.enum(['mock', 'none']),
  packages: z.array(packageSchema),
  limits: limitsSchema,
  /** paid in all; `sampleToman` came from the mock and is not money */
  revenue: z.object({ toman: z.number().int(), sampleToman: z.number().int() }),
});
export type AdminSponsorship = z.infer<typeof adminSponsorshipSchema>;

/**
 * Which sponsored places of one answer carry the mark. Those over the caps are ordinary results
 * in the same position. Whose turn it is changes every day, and is the same on the server and on
 * the phone. `maxInTop3` is for lists, with `results` in their order; a map has no first results.
 */
export function pickSponsored(
  results: readonly string[],
  sponsored: (id: string) => boolean,
  {
    maxPerAnswer,
    maxInTop3 = 3,
  }: Pick<Limits, 'maxPerAnswer'> & Partial<Pick<Limits, 'maxInTop3'>>,
  isoDay: string,
): Set<string> {
  const turn = (id: string) => {
    let h = 0x811c9dc5;
    for (const c of `${isoDay}:${id}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    // the last characters weigh too little without this
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    return (h ^ (h >>> 13)) >>> 0;
  };
  const top = new Set(results.slice(0, 3));
  const shown = new Set<string>();
  let inTop = 0;
  for (const id of results
    .filter(sponsored)
    .sort((a, b) => turn(a) - turn(b) || (a < b ? -1 : 1))) {
    if (shown.size >= maxPerAnswer) break;
    if (top.has(id) && inTop++ >= maxInTop3) continue;
    shown.add(id);
  }
  return shown;
}
