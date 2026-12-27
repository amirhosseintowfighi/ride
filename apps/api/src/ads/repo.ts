import {
  AD_SLOTS,
  EMERGENCY_CATEGORIES,
  pickSponsored,
  tehranDay,
  type Ad,
  type AdBody,
  type AdEvent,
  type AdminAd,
  type AdSlot,
  type AdsOverview,
  type SponsoredPlace,
} from '@ride/shared';
import { Prisma, type PrismaClient } from '../generated/prisma/client';
import { TODAY } from '../lib/day';
import { limitsOf } from '../lib/limits';

type Db = PrismaClient | Prisma.TransactionClient;
type Counts = { views: number; clicks: number };

/** the `slot` of sponsored places in the counts */
export const PLACES = 'places';
const LIVE = Prisma.sql`"startsOn" <= ${TODAY} AND "endsOn" >= ${TODAY}`;
const NONE: Counts = { views: 0, clicks: 0 };

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const days = (p: { startsOn: string; endsOn: string }) => ({
  startsOn: new Date(p.startsOn),
  endsOn: new Date(p.endsOn),
});

export const slotEnabled = async (db: Db, slot: AdSlot) =>
  (await db.adPlacement.findUnique({ where: { slot } }))?.enabled ?? false;

/** One of the direct ads that run today; when there are more they take turns by chance. */
export async function directAd(db: Db, slot: AdSlot): Promise<Ad | null> {
  const [ad] = await db.$queryRaw<Omit<Ad, 'sample'>[]>`
    SELECT id::text, advertiser, title, body, url FROM "Ad"
    WHERE ${slot} = ANY(slots) AND ${LIVE} ORDER BY random() LIMIT 1`;
  return ad ? { ...ad, sample: false } : null;
}

type Mark = Omit<SponsoredPlace, 'maxPerAnswer' | 'maxInTop3'>;
/**
 * Sponsored today, all of them or among `ids`. What a business bought counts only while staff
 * approve of the business and the place is still theirs.
 */
export const liveSponsors = (db: Db, ids?: string[]) =>
  db.$queryRaw<Mark[]>`
    SELECT DISTINCT ON (s."placeId") s."placeId"::text, s.label, s."endsOn"::text
    FROM "SponsorshipCampaign" s JOIN "Place" p ON p.id = s."placeId"
      LEFT JOIN "BusinessAccount" b ON b.id = s."businessId"
    WHERE s.status = 'active' AND ${LIVE} AND p."categoryKey" <> ALL(${EMERGENCY_CATEGORIES}::text[])
      AND (s."businessId" IS NULL OR (b.status = 'approved' AND p."businessId" = b.id))
      ${ids ? Prisma.sql`AND s."placeId" = ANY(${ids}::uuid[])` : Prisma.empty}
    ORDER BY s."placeId", s."endsOn" DESC`;

/**
 * The marks of one answer. Whoever is over the caps is an ordinary result: no mark, no count.
 * `results`: the whole list as it is shown, towns too; null for a map, which has no first results.
 */
export async function marksFor(
  db: Db,
  ids: string[],
  results: string[] | null = ids,
): Promise<Map<string, Pick<Mark, 'label' | 'endsOn'>>> {
  if (!ids.length) return new Map();
  const [paid, { maxPerAnswer, maxInTop3 }] = await Promise.all([
    liveSponsors(db, ids),
    limitsOf(db),
  ]);
  const marks = new Map(paid.map(({ placeId, ...mark }) => [placeId, mark]));
  const shown = pickSponsored(
    results ?? ids,
    (id) => marks.has(id),
    { maxPerAnswer, ...(results && { maxInTop3 }) },
    tehranDay(Date.now()),
  );
  return new Map([...shown].map((id) => [id, marks.get(id)!]));
}

export async function count(db: Db, slot: string, refs: string[], event: AdEvent) {
  const [views, clicks] = event === 'view' ? [1, 0] : [0, 1];
  // sorted: two requests with the same places would otherwise lock each other
  for (const ref of [...refs].sort())
    await db.$executeRaw`INSERT INTO "AdCount" (day, slot, ref, views, clicks)
      VALUES (${TODAY}, ${slot}, ${ref}, ${views}, ${clicks})
      ON CONFLICT (day, slot, ref) DO UPDATE SET
        views = "AdCount".views + EXCLUDED.views, clicks = "AdCount".clicks + EXCLUDED.clicks`;
}

const sums = (db: Db, by: 'slot' | 'ref', where: Prisma.Sql) => {
  const key = by === 'slot' ? Prisma.sql`slot` : Prisma.sql`ref`;
  return db.$queryRaw<(Counts & { key: string })[]>`
    SELECT ${key} AS key, SUM(views)::int AS views, SUM(clicks)::int AS clicks
    FROM "AdCount" WHERE ${where} GROUP BY ${key}`.then(
    (rows) => new Map(rows.map(({ key, ...n }) => [key, n])),
  );
};

export async function adTotals(db: Db, where: Prisma.Sql = Prisma.sql`true`) {
  const n = await sums(db, 'slot', where);
  return {
    slots: AD_SLOTS.map((slot) => ({ slot, ...(n.get(slot) ?? NONE) })),
    places: n.get(PLACES) ?? NONE,
  };
}

type AdRow = Prisma.AdGetPayload<object>;
export const adminAd = (a: AdRow, n: Counts = NONE): AdminAd => ({
  id: a.id,
  advertiser: a.advertiser,
  title: a.title,
  body: a.body,
  url: a.url,
  slots: a.slots as AdSlot[],
  startsOn: isoDay(a.startsOn),
  endsOn: isoDay(a.endsOn),
  ...n,
});
export const adData = (b: AdBody) => ({ ...b, ...days(b) });

export async function adsOverview(db: Db, network: string): Promise<AdsOverview> {
  const [totals, placements, ads, places] = await Promise.all([
    adTotals(db),
    db.adPlacement.findMany({ where: { enabled: true } }),
    db.ad.findMany({ orderBy: [{ endsOn: 'desc' }, { createdAt: 'desc' }] }),
    // set by hand; what businesses bought is under /admin/campaigns
    db.sponsorshipCampaign.findMany({
      where: { priceToman: null, status: 'active', placeId: { not: null } },
      orderBy: [{ endsOn: 'desc' }, { placeId: 'asc' }],
    }),
  ]);
  const refs = [...ads.map((a) => a.id), ...places.map((p) => p.placeId!)];
  const n = await sums(db, 'ref', Prisma.sql`ref = ANY(${refs}::text[])`);
  const on = new Set(placements.map((p) => p.slot));
  return {
    network,
    placements: totals.slots.map((s) => ({ ...s, enabled: on.has(s.slot) })),
    ads: ads.map((a) => adminAd(a, n.get(a.id))),
    places: places.map((p) => ({
      placeId: p.placeId!,
      placeName: p.placeName,
      label: p.label,
      startsOn: isoDay(p.startsOn),
      endsOn: isoDay(p.endsOn),
      ...(n.get(p.placeId!) ?? NONE),
    })),
  };
}
