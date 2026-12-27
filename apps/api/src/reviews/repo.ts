import type { AdminReview, Moderation, MyReview, Rating, Review, ReviewKind } from '@ride/shared';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/** Route and place reviews are two tables with the same columns, except whose review it is. */
const TABLE = {
  routes: { review: Prisma.sql`"RouteReview"`, subject: Prisma.sql`"routeId"` },
  places: { review: Prisma.sql`"PlaceReview"`, subject: Prisma.sql`"placeId"` },
};

export interface ReviewRow {
  id: string;
  subjectId: string;
  userId: string;
  stars: number;
  text: string | null;
  photoKey: string | null;
  moderation: Moderation;
  rejectReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}
const columns = (kind: ReviewKind) =>
  Prisma.sql`r.id::text, r.${TABLE[kind].subject}::text AS "subjectId", r."userId"::text, r.stars,
    r.text, r."photoKey", r.moderation::text, r."rejectReason", r."createdAt", r."updatedAt"`;

export async function ratings(db: Db, kind: ReviewKind, ids: string[]) {
  if (ids.length === 0) return new Map<string, Rating>();
  const { review, subject } = TABLE[kind];
  const rows = await db.$queryRaw<{ id: string; avg: number; count: number }[]>`
    SELECT ${subject}::text AS id, AVG(stars)::float8 AS avg, COUNT(*)::int AS count
    FROM ${review} WHERE moderation = 'approved' AND ${subject} = ANY(${ids}::uuid[]) GROUP BY 1`;
  return new Map<string, Rating>(
    rows.map((r) => [r.id, { avg: Math.round(r.avg * 10) / 10, count: r.count }]),
  );
}

export async function findReview(
  db: Db,
  kind: ReviewKind,
  by: { id: string } | { subjectId: string; userId: string },
  lock = false,
): Promise<ReviewRow | null> {
  const where =
    'id' in by
      ? Prisma.sql`r.id = ${by.id}::uuid`
      : Prisma.sql`r.${TABLE[kind].subject} = ${by.subjectId}::uuid AND r."userId" = ${by.userId}::uuid`;
  const [row] = await db.$queryRaw<ReviewRow[]>`
    SELECT ${columns(kind)} FROM ${TABLE[kind].review} r WHERE ${where}
    ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  return row ?? null;
}

/** One review per rider; every change of stars, text or photo waits for a moderator again. */
export async function saveReview(
  db: Db,
  kind: ReviewKind,
  r: { subjectId: string; userId: string; stars: number; text: string | null },
): Promise<void> {
  const { review, subject } = TABLE[kind];
  await db.$executeRaw`
    INSERT INTO ${review} (id, ${subject}, "userId", stars, text, "updatedAt")
    VALUES (gen_random_uuid(), ${r.subjectId}::uuid, ${r.userId}::uuid, ${r.stars}, ${r.text}, now())
    ON CONFLICT (${subject}, "userId") DO UPDATE SET stars = EXCLUDED.stars, text = EXCLUDED.text,
      moderation = 'pending', "rejectReason" = NULL, "moderatedAt" = NULL, "moderatedBy" = NULL,
      "updatedAt" = clock_timestamp()`;
  // the owner's answer was to the words before
  if (kind === 'places')
    await db.reviewReply.updateMany({
      where: { review: { placeId: r.subjectId, userId: r.userId } },
      data: { moderation: 'pending' },
    });
}

export async function setReviewPhoto(db: Db, kind: ReviewKind, id: string, key: string | null) {
  return db.$executeRaw`
    UPDATE ${TABLE[kind].review} SET "photoKey" = ${key}, moderation = 'pending', "rejectReason" = NULL,
      "moderatedAt" = NULL, "moderatedBy" = NULL, "updatedAt" = clock_timestamp()
    WHERE id = ${id}::uuid`;
}

export async function deleteReview(db: Db, kind: ReviewKind, id: string) {
  await db.$executeRaw`DELETE FROM ${TABLE[kind].review} WHERE id = ${id}::uuid`;
}

export async function decideReview(
  db: Db,
  kind: ReviewKind,
  id: string,
  d: { decision: 'approved' | 'rejected'; reason: string | null; by: string },
) {
  await db.$executeRaw`
    UPDATE ${TABLE[kind].review} SET moderation = ${d.decision}::"Moderation",
      "rejectReason" = ${d.reason}, "moderatedAt" = now(), "moderatedBy" = ${d.by}::uuid,
      "updatedAt" = clock_timestamp()
    WHERE id = ${id}::uuid`;
}

/** `reviews/<uuid>.webp`; the uuid is new for every photo, so an address never changes its picture */
export const reviewPhotoKey = (photoId: string) => `reviews/${photoId}.webp`;
const photoUrl = (key: string | null, admin = false) =>
  key && `${admin ? '/admin' : ''}/media/reviews/${key.slice('reviews/'.length, -'.webp'.length)}`;

const shown = (r: ReviewRow, admin = false) => ({
  id: r.id,
  stars: r.stars,
  text: r.text,
  photoUrl: photoUrl(r.photoKey, admin),
  createdAt: r.createdAt.toISOString(),
});

export const myReview = (r: ReviewRow): MyReview => ({
  ...shown(r),
  moderation: r.moderation,
  rejectReason: r.rejectReason,
});

export async function approvedReviews(db: Db, kind: ReviewKind, id: string): Promise<Review[]> {
  const rows = await db.$queryRaw<(ReviewRow & { author: string | null })[]>`
    SELECT ${columns(kind)}, u."displayName" AS author
    FROM ${TABLE[kind].review} r JOIN "User" u ON u.id = r."userId"
    WHERE r.${TABLE[kind].subject} = ${id}::uuid AND r.moderation = 'approved'
    ORDER BY r."createdAt" DESC, r.id LIMIT 100`;
  const replies =
    kind === 'places'
      ? await db.reviewReply.findMany({
          where: {
            moderation: 'approved',
            // only of who has the place now
            business: { status: 'approved', places: { some: { id } } },
            review: { placeId: id },
          },
          select: { reviewId: true, text: true },
        })
      : [];
  return rows.map((r) => {
    const reply = replies.find((x) => x.reviewId === r.id);
    return { ...shown(r), author: r.author, reply: reply ? { text: reply.text } : null };
  });
}

const queued = (kind: ReviewKind, moderation: Moderation) => Prisma.sql`
  SELECT ${kind}::text AS kind, ${columns(kind)}, u."displayName" AS author,
         ${kind === 'routes' ? Prisma.sql`s.title` : Prisma.sql`s.name`} AS "subjectName"
  FROM ${TABLE[kind].review} r JOIN "User" u ON u.id = r."userId"
  JOIN ${kind === 'routes' ? Prisma.sql`"Route"` : Prisma.sql`"Place"`} s ON s.id = r.${TABLE[kind].subject}
  WHERE r.moderation = ${moderation}::"Moderation"`;

/** Both kinds in one queue, oldest first. */
export async function reviewQueue(
  db: Db,
  {
    moderation,
    id,
    skip = 0,
    take,
  }: { moderation: Moderation; id?: string; skip?: number; take: number },
): Promise<{ items: AdminReview[]; total: number }> {
  const both = Prisma.sql`(${queued('routes', moderation)} UNION ALL ${queued('places', moderation)}) q`;
  const where = id ? Prisma.sql`WHERE q.id = ${id}` : Prisma.empty;
  const rows = await db.$queryRaw<
    (ReviewRow & { kind: ReviewKind; author: string | null; subjectName: string; total: number })[]
  >`SELECT q.*, COUNT(*) OVER ()::int AS total FROM ${both} ${where}
    ORDER BY q."createdAt", q.id LIMIT ${take} OFFSET ${skip}`;
  return {
    total: rows[0]?.total ?? 0,
    items: rows.map((r) => ({
      ...shown(r, true),
      author: r.author,
      kind: r.kind,
      subjectId: r.subjectId,
      subjectName: r.subjectName,
      moderation: r.moderation,
      rejectReason: r.rejectReason,
      version: r.updatedAt.toISOString(),
    })),
  };
}

export async function photoIsPublic(db: Db, key: string): Promise<boolean> {
  const where = { photoKey: key, moderation: 'approved' as const };
  return !!(
    (await db.routeReview.findFirst({ where, select: { id: true } })) ??
    (await db.placeReview.findFirst({ where, select: { id: true } }))
  );
}
