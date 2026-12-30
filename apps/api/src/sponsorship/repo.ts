import {
  addDays,
  jalaliYearLater,
  EMERGENCY_CATEGORIES,
  isSamplePayment,
  placementSchema,
  tehranDay,
  type AdminCampaign,
  type AdminSponsorship,
  type Campaign,
  type CampaignAction,
  type CampaignStatus,
  type OwnerAction,
  type PlaceStats,
  type SponsorshipPackage,
} from '@ride/shared';
import { isoDay } from '../ads/repo';
import type { Prisma } from '../generated/prisma/client';
import { type PrismaClient } from '../generated/prisma/client';
import { TODAY } from '../lib/day';
import { AppError, conflict } from '../lib/errors';
import { enqueue } from '../jobs/queue';
import { limitsOf } from '../lib/limits';
import { REFUND_JOB } from './payments';

type Db = PrismaClient | Prisma.TransactionClient;
type Tx = Prisma.TransactionClient;

export const today = () => tehranDay(Date.now());
export const asDate = (day: string) => new Date(day);

// ───────── room for one more ─────────

/** These hold their place and their days: nobody else can have them. */
const HOLDING: CampaignStatus[] = ['pending_review', 'active', 'paused'];

/** the smallest region around the place; "" = none that we know, all of those are one region */
export async function regionOf(db: Db, placeId: string): Promise<string> {
  const [r] = await db.$queryRaw<{ key: string }[]>`
    SELECT r.key FROM "Province" r, "Place" p
    WHERE p.id = ${placeId}::uuid AND ST_Covers(r.geom, p.point)
    ORDER BY ST_Area(r.geom), r.key LIMIT 1`;
  return r?.key ?? '';
}

interface Period {
  placeId: string;
  regionKey: string;
  startsOn: Date;
  endsOn: Date;
}
/**
 * One mark per place, and not more campaigns in a region than the cap. Campaigns count when their
 * days meet these. The lock lasts until the transaction ends, so two can't take the last place.
 */
export async function checkRoom(tx: Tx, p: Period, except?: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('sponsorship'))`;
  const meets: Prisma.SponsorshipCampaignWhereInput = {
    id: { not: except },
    status: { in: HOLDING },
    startsOn: { lte: p.endsOn },
    endsOn: { gte: p.startsOn },
  };
  if (await tx.sponsorshipCampaign.count({ where: { ...meets, placeId: p.placeId } }))
    throw conflict('already_sponsored');
  const { maxPerRegion } = await limitsOf(tx);
  const n = await tx.sponsorshipCampaign.count({
    // the place of a campaign may have been deleted
    where: { ...meets, regionKey: p.regionKey, placeId: { not: null } },
  });
  if (n >= maxPerRegion) throw conflict('region_full');
}

export function refuseEmergency(categoryKey: string) {
  // someone who is hurt looks for a hospital, not for an offer
  if (EMERGENCY_CATEGORIES.includes(categoryKey)) throw new AppError(400, 'emergency_place');
}

// ───────── reading ─────────

export const packagesOf = async (db: Db, onlyForSale = false): Promise<SponsorshipPackage[]> =>
  (
    await db.sponsorshipPackage.findMany({
      where: onlyForSale ? { active: true } : {},
      orderBy: [{ priceToman: 'asc' }, { id: 'asc' }],
    })
  ).map((p) => ({ ...p, placement: placementSchema.parse(p.placement) }));

const include = {
  business: { select: { id: true, name: true } },
  payments: { where: { status: 'paid' }, take: 1 },
} satisfies Prisma.SponsorshipCampaignInclude;
type Row = Prisma.SponsorshipCampaignGetPayload<{ include: typeof include }>;

/** Nothing runs at midnight: an active campaign is over when its last day is. */
export const statusOf = (c: { status: CampaignStatus; endsOn: Date }): CampaignStatus =>
  c.status === 'active' && isoDay(c.endsOn) < today() ? 'ended' : c.status;

/** the last day to use them is over */
export const creditExpired = (c: { creditExpiresOn: Date | null }) =>
  c.creditExpiresOn !== null && isoDay(c.creditExpiresOn) < today();

const base = (c: Row) => ({
  id: c.id,
  placeId: c.placeId,
  placeName: c.placeName,
  label: c.label,
  packageName: c.packageName,
  days: c.days,
  priceToman: c.priceToman,
  startsOn: isoDay(c.startsOn),
  endsOn: isoDay(c.endsOn),
  status: statusOf(c),
  reason: c.reason,
  paid: c.payments[0]
    ? {
        at: c.payments[0].paidAt!.toISOString(),
        sample: isSamplePayment(c.payments[0].provider),
        refund: c.payments[0].refund,
      }
    : null,
  pausedByOwner: c.pausedByOwner,
  creditDays: creditExpired(c) ? 0 : c.creditDays,
  creditExpiresOn: c.creditExpiresOn && isoDay(c.creditExpiresOn),
  creditExpired: c.creditDays > 0 && creditExpired(c),
  fromCredit: c.creditFrom !== null,
});

const NO_STATS = { views: 0, opens: 0, calls: 0, directions: 0 };

export async function campaignsOf(db: Db, businessId: string): Promise<Campaign[]> {
  const rows = await db.sponsorshipCampaign.findMany({
    where: { businessId },
    include,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const sums = await db.$queryRaw<({ id: string } & typeof NO_STATS)[]>`
    SELECT c.id::text, SUM(s.views)::int AS views, SUM(s.opens)::int AS opens,
           SUM(s.calls)::int AS calls, SUM(s.directions)::int AS directions
    FROM "SponsorshipCampaign" c JOIN "BusinessDailyStat" s
      ON s."placeId" = c."placeId" AND s.day BETWEEN c."startsOn" AND c."endsOn"
    WHERE c."businessId" = ${businessId}::uuid AND c.status IN ('active', 'paused', 'ended')
    GROUP BY c.id`;
  const of = new Map(sums.map(({ id, ...n }) => [id, n]));
  return rows.map((c) => ({ ...base(c), ...(of.get(c.id) ?? NO_STATS) }));
}

/** money that has to go back and hasn't yet */
const OPEN_REFUND = {
  status: 'paid',
  refund: { in: ['due', 'sending', 'check'] },
} satisfies Prisma.SponsorshipPaymentWhereInput;
export const openRefunds = (db: Db) => db.sponsorshipPayment.count({ where: OPEN_REFUND });

interface AdminQuery {
  id?: string;
  status?: CampaignStatus;
  openRefund?: boolean;
}
const where = (q: AdminQuery): Prisma.SponsorshipCampaignWhereInput => {
  const now = asDate(today());
  const byStatus: Prisma.SponsorshipCampaignWhereInput =
    q.status === 'active'
      ? { status: 'active', endsOn: { gte: now } }
      : q.status === 'ended'
        ? { OR: [{ status: 'ended' }, { status: 'active', endsOn: { lt: now } }] }
        : { status: q.status };
  // a draft is nobody's business yet, and what staff marked by hand is under «تبلیغ‌ها»
  return {
    id: q.id,
    priceToman: { not: null },
    ...(q.openRefund && { payments: { some: OPEN_REFUND } }),
    AND: [{ status: { not: 'draft' } }, byStatus],
  };
};

export async function adminCampaigns(
  db: Db,
  q: AdminQuery,
  skip: number,
  take: number,
): Promise<{ items: AdminCampaign[]; total: number }> {
  const [rows, total] = await Promise.all([
    db.sponsorshipCampaign.findMany({
      where: where(q),
      include,
      // who has waited longest comes first; otherwise the newest
      orderBy: [{ createdAt: q.status === 'pending_review' ? 'asc' : 'desc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.sponsorshipCampaign.count({ where: where(q) }),
  ]);
  const ids = rows.map((r) => r.id);
  const counts = await db.$queryRaw<{ id: string; views: number; clicks: number }[]>`
    SELECT c.id::text, SUM(n.views)::int AS views, SUM(n.clicks)::int AS clicks
    FROM "SponsorshipCampaign" c JOIN "AdCount" n
      ON n.slot = 'places' AND n.ref = c."placeId"::text AND n.day BETWEEN c."startsOn" AND c."endsOn"
    WHERE c.id = ANY(${ids}::uuid[]) AND c.status IN ('active', 'paused', 'ended') GROUP BY c.id`;
  const of = new Map(counts.map(({ id, ...n }) => [id, n]));
  return {
    total,
    items: rows.map((c) => ({
      ...base(c),
      ...(of.get(c.id) ?? { views: 0, clicks: 0 }),
      business: c.business,
      createdAt: c.createdAt.toISOString(),
    })),
  };
}

export async function revenue(db: Db): Promise<AdminSponsorship['revenue']> {
  const rows = await db.$queryRaw<{ sample: boolean; toman: number }[]>`
    SELECT provider <> 'zarinpal' AS sample, SUM("amountToman")::float8 AS toman
    FROM "SponsorshipPayment" WHERE status = 'paid' AND refund IS NULL GROUP BY 1`;
  const of = (sample: boolean) => rows.find((r) => r.sample === sample)?.toman ?? 0;
  return { toman: of(false), sampleToman: of(true) };
}

// ───────── staff ─────────

const FROM: Record<CampaignAction, CampaignStatus> = {
  approve: 'pending_review',
  reject: 'pending_review',
  pause: 'active',
  resume: 'paused',
  stop: 'active',
};
const TO: Record<CampaignAction, CampaignStatus> = {
  approve: 'active',
  reject: 'rejected',
  pause: 'paused',
  resume: 'active',
  stop: 'ended',
};

export async function lockCampaign(tx: Tx, id: string, businessId?: string) {
  await tx.$queryRaw`SELECT 1 FROM "SponsorshipCampaign" WHERE id = ${id}::uuid FOR UPDATE`;
  return tx.sponsorshipCampaign.findFirst({
    where: { id, businessId },
    include: { place: true, business: true, package: true },
  });
}
type Locked = NonNullable<Awaited<ReturnType<typeof lockCampaign>>>;

/**
 * When staff pause, that day is given back too. An owner has had it: pausing every evening would
 * otherwise never end.
 */
function firstLostDay(c: Locked): string {
  const pausedOn = isoDay(c.pausedOn!);
  const from = c.pausedByOwner ? addDays(pausedOn, 1) : pausedOn;
  const startsOn = isoDay(c.startsOn);
  return from > startsOn ? from : startsOn;
}

/** `moved` by the days that were lost: waiting for the review, or paused */
function newPeriod(c: Locked, action: 'approve' | 'resume') {
  const now = today();
  const [startsOn, endsOn] = [isoDay(c.startsOn), isoDay(c.endsOn)];
  if (action === 'approve') {
    const start = startsOn < now ? now : startsOn;
    return { startsOn: asDate(start), endsOn: asDate(addDays(start, c.days - 1)) };
  }
  const lostFrom = firstLostDay(c);
  const lost = Math.max(0, (Date.parse(now) - Date.parse(lostFrom)) / 86_400_000);
  return { startsOn: c.startsOn, endsOn: asDate(addDays(endsOn, lost)) };
}

export async function decideCampaign(
  tx: Tx,
  c: Locked,
  action: CampaignAction,
  reason: string | null,
  by: string,
) {
  const status = statusOf(c);
  if (status !== FROM[action] && !(action === 'stop' && status === 'paused'))
    throw conflict('wrong_status');
  if (action === 'resume' && c.pausedByOwner) throw conflict('paused_by_owner');
  const data: Prisma.SponsorshipCampaignUncheckedUpdateInput = {
    status: TO[action],
    reason,
    reviewedBy: by,
    reviewedAt: new Date(),
    pausedOn: action === 'pause' ? asDate(today()) : null,
    pausedByOwner: false,
  };
  if (action === 'approve' || action === 'resume') await mayRun(tx, c, action, data);
  if (action === 'reject') await giveBack(tx, c);
  return tx.sponsorshipCampaign.update({ where: { id: c.id }, data });
}

/** checks again what was true when it was bought, and sets its days */
async function mayRun(
  tx: Tx,
  c: Locked,
  action: 'approve' | 'resume',
  data: Prisma.SponsorshipCampaignUncheckedUpdateInput,
) {
  if (c.business?.status !== 'approved') throw conflict('business_not_approved');
  if (!c.place || c.place.businessId !== c.businessId) throw conflict('not_your_place');
  refuseEmergency(c.place.categoryKey);
  const period = newPeriod(c, action);
  await checkRoom(tx, { ...c, placeId: c.place.id, ...period }, c.id);
  Object.assign(data, period);
}

/** Staff said no: the money goes back by itself, or the days, if it was paid with those. */
async function giveBack(tx: Tx, c: Locked) {
  if (c.creditFrom)
    await tx.sponsorshipCampaign.update({
      where: { id: c.creditFrom },
      data: { creditDays: { increment: c.days } },
    });
  const p = await tx.sponsorshipPayment.findFirst({ where: { campaignId: c.id, status: 'paid' } });
  if (!p) return;
  await tx.sponsorshipPayment.update({ where: { id: p.id }, data: { refund: 'due' } });
  await enqueue(tx, REFUND_JOB, { payment: p.id });
}

// ───────── the owner ─────────

/** Days from `from` to the last one, both of them. */
const daysLeft = (from: string, c: Locked) =>
  Math.max(0, (Date.parse(isoDay(c.endsOn)) - Date.parse(from)) / 86_400_000 + 1);

/** Pausing and stopping give no money back; what is left goes on, or into another campaign. */
export async function ownerAction(tx: Tx, c: Locked, action: OwnerAction) {
  const status = statusOf(c);
  const from: Record<OwnerAction, CampaignStatus[]> = {
    pause: ['active'],
    resume: ['paused'],
    stop: ['pending_review', 'active', 'paused'],
  };
  if (!from[action].includes(status)) throw conflict('wrong_status');
  if (status === 'paused' && !c.pausedByOwner) throw conflict('paused_by_staff');
  const now = today();
  const data: Prisma.SponsorshipCampaignUncheckedUpdateInput = {
    pausedOn: null,
    pausedByOwner: false,
    reason: null,
  };
  if (action === 'pause')
    Object.assign(data, { status: 'paused', pausedOn: asDate(now), pausedByOwner: true });
  if (action === 'resume') {
    data.status = 'active';
    await mayRun(tx, c, 'resume', data);
  }
  if (action === 'stop') {
    data.status = 'ended';
    // days that were credited before keep their date, or using and stopping would renew them
    data.creditExpiresOn = c.creditExpiresOn ?? asDate(jalaliYearLater(now));
    const startsOn = isoDay(c.startsOn);
    if (status === 'pending_review') data.creditDays = c.days;
    else {
      const tomorrow = addDays(now, 1);
      // a day that has begun is used
      const unused =
        status === 'paused' ? firstLostDay(c) : startsOn > tomorrow ? startsOn : tomorrow;
      data.creditDays = startsOn > now ? c.days : daysLeft(unused, c);
      // the numbers of the days after it belong to somebody else
      if (startsOn <= now) data.endsOn = asDate(addDays(unused, -1));
    }
  }
  return tx.sponsorshipCampaign.update({ where: { id: c.id }, data });
}

// ───────── numbers for the owner ─────────

type Counter = keyof typeof NO_STATS;
/** Only places somebody looks after. No rider, no address, no time of day. */
export async function countPlaces(db: Db, ids: string[], what: Counter): Promise<void> {
  const n = { ...NO_STATS, [what]: 1 };
  // sorted by the SELECT: two requests with the same places would otherwise lock each other
  await db.$executeRaw`
    INSERT INTO "BusinessDailyStat" ("placeId", day, views, opens, calls, directions)
    SELECT id, ${TODAY}, ${n.views}::int, ${n.opens}::int, ${n.calls}::int, ${n.directions}::int
    FROM "Place" WHERE id = ANY(${ids}::uuid[]) AND "businessId" IS NOT NULL ORDER BY id
    ON CONFLICT ("placeId", day) DO UPDATE SET
      views = "BusinessDailyStat".views + EXCLUDED.views,
      opens = "BusinessDailyStat".opens + EXCLUDED.opens,
      calls = "BusinessDailyStat".calls + EXCLUDED.calls,
      directions = "BusinessDailyStat".directions + EXCLUDED.directions`;
}

const STAT_DAYS = 30;
export async function placeStats(db: Db, placeId: string): Promise<PlaceStats> {
  const first = addDays(today(), 1 - STAT_DAYS);
  const rows = await db.businessDailyStat.findMany({
    where: { placeId, day: { gte: asDate(first) } },
  });
  const of = new Map(rows.map((r) => [isoDay(r.day), r]));
  return Array.from({ length: STAT_DAYS }, (_, i) => {
    const day = addDays(first, i);
    const { views, opens, calls, directions } = of.get(day) ?? NO_STATS;
    return { day, views, opens, calls, directions };
  });
}
