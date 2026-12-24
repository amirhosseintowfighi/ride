import { hazardExpiry } from '@ride/models';
import type { AdminHazard, Hazard, HazardType, Moderation } from '@ride/shared';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

type Tx = Prisma.TransactionClient;
type Db = PrismaClient | Tx;

interface Row {
  id: string;
  type: HazardType;
  lat: number;
  lon: number;
  headingDeg: number | null;
  audioKey: string | null;
  reporterId: string;
  author: string | null;
  confirms: number;
  denies: number;
  moderation: Moderation;
  createdAt: Date;
  expiresAt: Date;
  myVote: 1 | -1 | null;
}

/** a second report of the same thing this close is a confirmation, not another icon */
const SAME_M = 100;
const LIVE = Prisma.sql`h.moderation <> 'rejected' AND h."expiresAt" > (now() AT TIME ZONE 'UTC')`;
const metres = (p: { lat: number; lon: number }) => Prisma.sql`
  ST_DistanceSphere(h.point, ST_SetSRID(ST_MakePoint(${p.lon}, ${p.lat}), 4326))`;

const rows = (db: Db, where: Prisma.Sql, tail: Prisma.Sql, userId: string | null = null) =>
  db.$queryRaw<Row[]>`
    SELECT h.id::text, h.type::text, ST_Y(h.point) AS lat, ST_X(h.point) AS lon, h."headingDeg",
      h."audioKey", h."reporterId"::text, u."displayName" AS author, h.confirms, h.denies,
      h.moderation::text, h."createdAt", h."expiresAt", v.vote AS "myVote"
    FROM "HazardReport" h JOIN "User" u ON u.id = h."reporterId"
    LEFT JOIN "HazardVote" v ON v."hazardId" = h.id AND v."userId" = ${userId}::uuid
    WHERE h.point IS NOT NULL AND ${where} ${tail}`;

export const hazardAudioKey = (id: string) => `hazards/${id}.m4a`;

const base = (r: Row) => ({
  id: r.id,
  type: r.type,
  lat: r.lat,
  lon: r.lon,
  headingDeg: r.headingDeg,
  reportedAt: r.createdAt.toISOString(),
  expiresAt: r.expiresAt.toISOString(),
  confirms: r.confirms,
  denies: r.denies,
});
const forRider = (r: Row, userId: string): Hazard => ({
  ...base(r),
  mine: r.reporterId === userId,
  myVote: r.myVote,
  audioUrl: r.audioKey && r.moderation === 'approved' ? `/media/hazards/${r.id}` : null,
});

export async function hazardsIn(
  db: Db,
  [w, s, e, n]: readonly [number, number, number, number],
  userId: string,
): Promise<Hazard[]> {
  const found = await rows(
    db,
    Prisma.sql`${LIVE} AND h.point && ST_MakeEnvelope(${w}, ${s}, ${e}, ${n}, 4326)`,
    Prisma.sql`ORDER BY h."createdAt" DESC LIMIT 500`,
    userId,
  );
  return found.map((r) => forRider(r, userId));
}

export async function hazardFor(db: Db, id: string, userId: string): Promise<Hazard | null> {
  const [r] = await rows(db, Prisma.sql`h.id = ${id}::uuid`, Prisma.empty, userId);
  return r ? forRider(r, userId) : null;
}

export async function sameHazard(
  db: Db,
  type: HazardType,
  p: { lat: number; lon: number },
): Promise<{ id: string; reporterId: string } | null> {
  const [r] = await rows(
    db,
    Prisma.sql`${LIVE} AND h.type = ${type}::"HazardType"
      AND h.point && ST_Expand(ST_SetSRID(ST_MakePoint(${p.lon}, ${p.lat}), 4326), 0.002)
      AND ${metres(p)} <= ${SAME_M}`,
    Prisma.sql`ORDER BY ${metres(p)} LIMIT 1`,
  );
  return r ?? null;
}

export async function insertHazard(
  tx: Tx,
  h: {
    id: string;
    type: HazardType;
    lat: number;
    lon: number;
    headingDeg: number | null;
    reporterId: string;
    createdAt: Date;
  },
) {
  const { lat, lon, ...data } = h;
  await tx.hazardReport.create({
    data: { ...data, expiresAt: new Date(hazardExpiry(h.type, h.createdAt.getTime(), [])) },
  });
  await tx.$executeRaw`UPDATE "HazardReport"
    SET point = ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326) WHERE id = ${h.id}::uuid`;
}

/** The hazard with its distance to a rider, locked: votes are counted one after the other. */
export async function lockHazard(tx: Tx, id: string, p: { lat: number; lon: number }) {
  const [r] = await tx.$queryRaw<
    { type: HazardType; reporterId: string; createdAt: Date; live: boolean; awayM: number }[]
  >`SELECT h.type::text, h."reporterId"::text, h."createdAt", (${LIVE}) AS live,
      ${metres(p)} AS "awayM"
    FROM "HazardReport" h WHERE h.id = ${id}::uuid AND h.point IS NOT NULL FOR UPDATE`;
  return r ?? null;
}

export async function castVote(
  tx: Tx,
  h: { id: string; type: HazardType; createdAt: Date },
  userId: string,
  vote: 1 | -1,
) {
  const key = { hazardId_userId: { hazardId: h.id, userId } };
  const old = await tx.hazardVote.findUnique({ where: key });
  // the same answer again only counts as new when it says «still there»
  if (old?.vote === -1 && vote === -1) return;
  await tx.hazardVote.upsert({
    where: key,
    create: { hazardId: h.id, userId, vote },
    update: { vote, createdAt: new Date() },
  });
  const votes = await tx.hazardVote.findMany({ where: { hazardId: h.id } });
  await tx.hazardReport.update({
    where: { id: h.id },
    data: {
      confirms: votes.filter((v) => v.vote === 1).length,
      denies: votes.filter((v) => v.vote === -1).length,
      expiresAt: new Date(
        hazardExpiry(
          h.type,
          h.createdAt.getTime(),
          votes.map((v) => ({ at: v.createdAt.getTime(), vote: v.vote === 1 ? 1 : -1 })),
        ),
      ),
    },
  });
}

export type HazardQueue = 'waiting' | 'live' | 'rejected';
const QUEUE: Record<HazardQueue, Prisma.Sql> = {
  // also expired ones with a voice note: someone may have said something that needs an answer
  waiting: Prisma.sql`h.moderation = 'pending' AND (${LIVE} OR h."audioKey" IS NOT NULL)`,
  live: LIVE,
  rejected: Prisma.sql`h.moderation = 'rejected'`,
};

const forAdmin = (r: Row): AdminHazard => ({
  ...base(r),
  audioUrl: r.audioKey && `/admin/media/hazards/${r.id}`,
  hasAudio: !!r.audioKey,
  moderation: r.moderation,
  reporterId: r.reporterId,
  author: r.author,
  live: r.moderation !== 'rejected' && r.expiresAt.getTime() > Date.now(),
});

export async function hazardQueue(db: Db, state: HazardQueue, skip: number, take: number) {
  const [items, [n]] = await Promise.all([
    rows(
      db,
      QUEUE[state],
      Prisma.sql`ORDER BY h."createdAt" DESC, h.id LIMIT ${take} OFFSET ${skip}`,
    ),
    db.$queryRaw<{ total: number }[]>`SELECT COUNT(*)::int AS total FROM "HazardReport" h
      WHERE h.point IS NOT NULL AND ${QUEUE[state]}`,
  ]);
  return { items: items.map(forAdmin), total: n!.total };
}

export async function adminHazard(db: Db, id: string): Promise<AdminHazard | null> {
  const [r] = await rows(db, Prisma.sql`h.id = ${id}::uuid`, Prisma.empty);
  return r ? forAdmin(r) : null;
}
