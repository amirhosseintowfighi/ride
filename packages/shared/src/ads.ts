import { z } from 'zod';

/**
 * Every place an ad may appear, all of them pages someone reads standing still. There is no slot
 * for the map, navigation, recording, hazards, SOS or the crash countdown, so nothing can be sold
 * there by a setting (D-056).
 */
export const AD_SLOTS_FA = {
  route_detail: 'صفحه‌ی مسیر',
  place_detail: 'صفحه‌ی مکان',
  ride_summary: 'خلاصه‌ی سفر ثبت‌شده',
  trips_list: 'سفرهای من (ذخیره‌شده)',
  journal: 'سفرهای ثبت‌شده',
} as const;
export type AdSlot = keyof typeof AD_SLOTS_FA;
export const AD_SLOTS = Object.keys(AD_SLOTS_FA) as [AdSlot, ...AdSlot[]];
export const adSlotSchema = z.enum(AD_SLOTS);

const httpsUrl = z.url({ protocol: /^https$/ }).max(500);
const isoDay = z.iso.date();
const period = { startsOn: isoDay, endsOn: isoDay };
const inOrder = (p: { startsOn: string; endsOn: string }) => p.startsOn <= p.endsOn;
const orderIssue = { path: ['endsOn'], message: 'ends_before_start' };

/** Text only: no picture, no script, nothing that is fetched from somebody else's server. */
const adText = {
  advertiser: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(60),
  body: z.string().trim().min(1).max(140).nullable(),
  url: httpsUrl,
};
export const adSchema = z.object({
  id: z.string().max(80),
  ...adText,
  /** made up by the mock network: says so on the screen */
  sample: z.boolean(),
});
export type Ad = z.infer<typeof adSchema>;

export const adBodySchema = z
  .object({ ...adText, slots: z.array(adSlotSchema).min(1).max(AD_SLOTS.length), ...period })
  .refine(inOrder, orderIssue);
export type AdBody = z.infer<typeof adBodySchema>;

export const adEventSchema = z.enum(['view', 'click']);
export type AdEvent = z.infer<typeof adEventSchema>;
export const adEventBodySchema = z.object({ id: z.string().max(80), event: adEventSchema });

// ───────── sponsored places ─────────

/** Never sponsored: who looks for these is not shopping. */
export const EMERGENCY_CATEGORIES = ['hospital'];

export const sponsorshipBodySchema = z
  .object({ label: z.string().trim().min(1).max(60), ...period })
  .refine(inOrder, orderIssue);
export type SponsorshipBody = z.infer<typeof sponsorshipBodySchema>;

export const sponsoredMarkSchema = z.object({
  label: z.string(),
  /** the last day (Tehran) the marker is shown; the phone checks it too, for when it is offline */
  endsOn: isoDay,
});
export const sponsoredPlaceSchema = sponsoredMarkSchema.extend({
  placeId: z.string().uuid(),
  /** how many marks one answer, and its first three results, may have (see pickSponsored); in every row, for phones offline */
  maxPerAnswer: z.number().int().default(3),
  maxInTop3: z.number().int().default(1),
});
export type SponsoredPlace = z.infer<typeof sponsoredPlaceSchema>;

/** what the owner of a place sees as totals; the opening of a sponsored place is a `click` below */
export const placeEventBodySchema = z.object({ event: z.enum(['open', 'call', 'direction']) });
/** view = its marker was in a list of results, click = its card was opened */
export const sponsoredEventBodySchema = z.object({
  event: adEventSchema,
  ids: z.array(z.string().uuid()).min(1).max(50),
});

// ───────── admin ─────────

const counts = { views: z.number().int(), clicks: z.number().int() };
export const adTotalsSchema = z.object({
  slots: z.array(z.object({ slot: adSlotSchema, ...counts })),
  places: z.object(counts),
});

export const adPlacementBodySchema = z.object({ enabled: z.boolean() });
export const adminAdSchema = z.object({
  id: z.string().uuid(),
  ...adText,
  slots: z.array(adSlotSchema),
  ...period,
  ...counts,
});
export type AdminAd = z.infer<typeof adminAdSchema>;
export const adminSponsoredPlaceSchema = z.object({
  placeId: z.string().uuid(),
  placeName: z.string(),
  label: z.string(),
  ...period,
  ...counts,
});
export type AdminSponsoredPlace = z.infer<typeof adminSponsoredPlaceSchema>;

export const adsOverviewSchema = z.object({
  /** ADS_PROVIDER: who fills a slot that has no direct ad */
  network: z.string(),
  /** counts since the beginning; the network's own ads are included here */
  placements: z.array(z.object({ slot: adSlotSchema, enabled: z.boolean(), ...counts })),
  ads: z.array(adminAdSchema),
  places: z.array(adminSponsoredPlaceSchema),
});
export type AdsOverview = z.infer<typeof adsOverviewSchema>;
