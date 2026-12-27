import {
  claimFieldsSchema,
  type AdminBusiness,
  type AdminClaim,
  type AdminReply,
  type BusinessReviews,
  type ClaimFields,
  type Moderation,
  type PlaceClaim,
} from '@ride/shared';
import { DELETE_FILES_JOB } from '../account/delete';
import { DECISION_SMS_JOB } from './sms';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { enqueue } from '../jobs/queue';
import { conflict } from '../lib/errors';
import { PHOTO_THUMBNAILS_JOB } from '../places/photos';
import { adminPlace, setFuelTypes, setPoint } from '../places/repo';
import { approvedReviews } from '../reviews/repo';

type Db = PrismaClient | Prisma.TransactionClient;
type Tx = Prisma.TransactionClient;

const claimInclude = {
  place: { select: { name: true } },
  photos: { select: { id: true, purpose: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.PlaceClaimInclude;
type ClaimRow = Prisma.PlaceClaimGetPayload<{ include: typeof claimInclude }>;

const fieldsOf = (c: { fields: Prisma.JsonValue }): ClaimFields | null =>
  c.fields === null ? null : claimFieldsSchema.parse(c.fields);

export const claimName = (c: { fields: Prisma.JsonValue; place: { name: string } | null }) =>
  c.place?.name ?? fieldsOf(c)?.name ?? '';

export function toClaim(c: ClaimRow): PlaceClaim {
  const fields = fieldsOf(c);
  return {
    id: c.id,
    kind: c.kind,
    placeId: c.placeId,
    placeName: claimName(c),
    fields,
    proof: c.proof,
    dispute: c.dispute,
    evidence: c.evidence,
    status: c.status,
    reason: c.reason,
    createdAt: c.createdAt.toISOString(),
    photos: c.photos,
  };
}

export async function claimsOf(db: Db, businessId: string): Promise<PlaceClaim[]> {
  const rows = await db.placeClaim.findMany({
    where: { businessId },
    include: claimInclude,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return rows.map(toClaim);
}

// ───────── staff queues ─────────

const businessInclude = {
  places: { select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 50 },
  _count: { select: { claims: { where: { status: 'pending' } } } },
} satisfies Prisma.BusinessAccountInclude;

export async function adminBusinesses(
  db: Db,
  where: Prisma.BusinessAccountWhereInput,
  skip: number,
  take: number,
): Promise<{ items: AdminBusiness[]; total: number }> {
  const [rows, total] = await Promise.all([
    db.businessAccount.findMany({
      where,
      include: businessInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.businessAccount.count({ where }),
  ]);
  return {
    total,
    items: rows.map((b) => ({
      id: b.id,
      name: b.name,
      contactPhone: b.contactPhone,
      status: b.status,
      statusReason: b.statusReason,
      createdAt: b.createdAt.toISOString(),
      places: b.places,
      openClaims: b._count.claims,
    })),
  };
}

/** «+98 21 …», «0098 21-…» and «021…» are the same number */
const digits = (phone: string) =>
  phone
    .replace(/\D/g, '')
    .replace(/^(00)?98(?=\d{8,10}$)/, '')
    .replace(/^0/, '');
const samePhone = (a: string, b: string) => (digits(a) === digits(b) ? 'same' : 'different');

const NEARBY_M = 200;
const placesNear = (db: Db, { lat, lon }: ClaimFields) =>
  db.$queryRaw<{ id: string; name: string; distanceM: number }[]>`
    SELECT id::text, name, ROUND(ST_Distance(point::geography, p.g::geography))::int AS "distanceM"
    FROM "Place", (SELECT ST_SetSRID(ST_MakePoint(${lon}::float8, ${lat}::float8), 4326) AS g) p
    WHERE point && ST_Expand(p.g, 0.003) AND ST_DWithin(point::geography, p.g::geography, ${NEARBY_M}::float8)
    ORDER BY 3, name LIMIT 10`;

/** a place is free when nobody has it, or only a business that staff have closed */
export const holderOf = (db: Db, placeId: string, except: string) =>
  db.businessAccount.findFirst({
    where: { places: { some: { id: placeId } }, id: { not: except }, status: 'approved' },
    select: { name: true },
  });

export async function adminClaims(
  db: Db,
  where: Prisma.PlaceClaimWhereInput,
  skip: number,
  take: number,
): Promise<{ items: AdminClaim[]; total: number }> {
  const [rows, total] = await Promise.all([
    db.placeClaim.findMany({
      where,
      include: {
        ...claimInclude,
        business: { include: { members: { select: { user: { select: { phoneE164: true } } } } } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.placeClaim.count({ where }),
  ]);
  const items = await Promise.all(
    rows.map(async (c): Promise<AdminClaim> => {
      const claim = toClaim(c);
      const [place, holder, rivals, nearby] = await Promise.all([
        c.placeId ? adminPlace(db, c.placeId) : null,
        c.placeId ? holderOf(db, c.placeId, c.businessId) : null,
        c.kind === 'existing' && c.status === 'pending'
          ? db.placeClaim.count({
              where: { id: { not: c.id }, placeId: c.placeId, kind: 'existing', status: 'pending' },
            })
          : 0,
        c.kind === 'new' && c.status === 'pending' ? placesNear(db, claim.fields!) : [],
      ]);
      const { id, name, contactPhone, status } = c.business;
      return {
        ...claim,
        version: c.updatedAt.toISOString(),
        business: { id, name, contactPhone, status },
        current: place && {
          categoryKey: place.categoryKey,
          name: place.name,
          lat: place.lat,
          lon: place.lon,
          address: place.address,
          phone: place.phone,
          openingHours: place.openingHours,
        },
        heldBy: holder?.name ?? null,
        rivals,
        phoneCheck: c.proofPhone
          ? {
              number: c.proofPhone,
              place: !place?.phone ? 'none' : samePhone(place.phone, c.proofPhone),
              signedIn: c.business.members.some(
                (m) => samePhone(m.user.phoneE164, c.proofPhone!) === 'same',
              ),
            }
          : null,
        nearby,
      };
    }),
  );
  return { items, total };
}

/** Everything a decision changes. The caller holds the lock on the claim and has checked its version. */
export async function decideClaim(
  tx: Tx,
  c: Prisma.PlaceClaimGetPayload<{ include: { photos: true; business: true } }>,
  d: { decision: 'approved' | 'rejected'; reason: string | null; by: string },
): Promise<void> {
  let placeId = c.placeId;
  if (d.decision === 'approved') {
    if (c.business.status !== 'approved') throw conflict('business_not_approved');
    if (
      (c.proof === 'sign' || c.proof === 'licence') &&
      !c.photos.some((p) => p.purpose === 'evidence')
    )
      throw conflict('no_evidence_photo');
    placeId = await apply(tx, c);
    for (const p of c.photos.filter((x) => x.purpose === 'place')) {
      // from here on a photo like any other: thumbnails, then a moderator
      const photo = await tx.placePhoto.create({
        data: {
          placeId,
          storageKey: p.storageKey,
          width: p.width,
          height: p.height,
          bytes: p.bytes,
        },
      });
      await enqueue(tx, PHOTO_THUMBNAILS_JOB, { photoId: photo.id });
    }
  }
  // papers are not kept longer than they are needed
  const gone = c.photos.filter((p) => d.decision === 'rejected' || p.purpose === 'evidence');
  if (gone.length) await enqueue(tx, DELETE_FILES_JOB, { keys: gone.map((p) => p.storageKey) });
  await tx.placeClaimPhoto.deleteMany({ where: { claimId: c.id } });
  await tx.placeClaim.update({
    where: { id: c.id },
    data: {
      status: d.decision,
      reason: d.reason,
      placeId,
      decidedBy: d.by,
      decidedAt: new Date(),
    },
  });
  await enqueue(tx, DECISION_SMS_JOB, { claim: c.id });
}

/** What was asked for, done to "Place". Never touches `verified`, its note, or the reviews of others. */
async function apply(tx: Tx, c: Prisma.PlaceClaimGetPayload<object>): Promise<string> {
  const { businessId } = c;
  const fields = fieldsOf(c);
  const columns = fields && {
    categoryKey: fields.categoryKey,
    name: fields.name,
    address: fields.address,
    phone: fields.phone,
    openingHours: fields.openingHours,
  };
  if (c.kind === 'new') {
    const { id } = await tx.place.create({ data: { ...columns!, businessId, source: 'user' } });
    await setPoint(tx, id, fields!.lat, fields!.lon);
    await setFuelTypes(tx, id, fields!.categoryKey, []);
    return id;
  }
  const placeId = c.placeId!;
  await tx.$queryRaw`SELECT 1 FROM "Place" WHERE id = ${placeId}::uuid FOR UPDATE`;
  const place = await tx.place.findUniqueOrThrow({ where: { id: placeId } });
  if (c.kind === 'existing') {
    // only a dispute takes a place away from somebody
    if (!c.dispute && (await holderOf(tx, placeId, businessId))) throw conflict('place_taken');
    await tx.place.update({ where: { id: placeId }, data: { businessId } });
    // nobody rates themselves
    await tx.placeReview.updateMany({
      where: { placeId, user: { business: { businessId } } },
      data: { moderation: 'rejected', rejectReason: 'صاحب مکان به مکان خودش امتیاز نمی‌دهد.' },
    });
    return placeId;
  }
  if (place.businessId !== businessId) throw conflict('not_your_place');
  await tx.place.update({
    where: { id: placeId },
    // like an edit by staff: the next OSM import leaves the row alone
    data: { ...columns!, ...(place.source === 'osm' && { source: 'admin' as const }) },
  });
  await setPoint(tx, placeId, fields!.lat, fields!.lon);
  await setFuelTypes(tx, placeId, fields!.categoryKey, undefined);
  return placeId;
}

// ───────── answers to reviews ─────────

export async function businessReviews(db: Db, placeId: string): Promise<BusinessReviews> {
  const reviews = await approvedReviews(db, 'places', placeId);
  const replies = await db.reviewReply.findMany({
    where: { reviewId: { in: reviews.map((r) => r.id) } },
  });
  return reviews.map(({ reply: _, ...r }) => {
    const own = replies.find((x) => x.reviewId === r.id);
    return {
      ...r,
      ownReply: own
        ? { text: own.text, moderation: own.moderation, rejectReason: own.rejectReason }
        : null,
    };
  });
}

export async function replyQueue(
  db: Db,
  q: { moderation?: Moderation; placeId?: string; id?: string },
  skip: number,
  take: number,
): Promise<{ items: AdminReply[]; total: number }> {
  const where: Prisma.ReviewReplyWhereInput = {
    ...(q.moderation && { moderation: q.moderation }),
    ...(q.id && { id: q.id }),
    // the rider's words must be public before the answer to them is read
    review: { moderation: 'approved', ...(q.placeId && { placeId: q.placeId }) },
  };
  const [rows, total] = await Promise.all([
    db.reviewReply.findMany({
      where,
      include: {
        business: { select: { name: true } },
        review: {
          select: { stars: true, text: true, place: { select: { id: true, name: true } } },
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.reviewReply.count({ where }),
  ]);
  return {
    total,
    items: rows.map((r) => ({
      id: r.id,
      text: r.text,
      moderation: r.moderation,
      rejectReason: r.rejectReason,
      version: r.updatedAt.toISOString(),
      placeId: r.review.place.id,
      placeName: r.review.place.name,
      businessName: r.business.name,
      review: { stars: r.review.stars, text: r.review.text },
    })),
  };
}

export const waitingForStaff = async (db: Db) => {
  const [businesses, claims, replies, campaigns] = await Promise.all([
    db.businessAccount.count({ where: { status: 'pending' } }),
    db.placeClaim.count({ where: { status: 'pending' } }),
    db.reviewReply.count({ where: { moderation: 'pending', review: { moderation: 'approved' } } }),
    db.sponsorshipCampaign.count({ where: { status: 'pending_review' } }),
  ]);
  return { businesses, claims, replies, campaigns };
};
