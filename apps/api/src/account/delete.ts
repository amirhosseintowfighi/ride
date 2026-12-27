import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client';
import { enqueue, type JobHandler } from '../jobs/queue';
import { conflict } from '../lib/errors';
import type { StorageProvider } from '../providers/storage';

export const DELETE_FILES_JOB = 'files.delete';
const filesPayload = z.object({ keys: z.array(z.string()) });

/** A job, so a file isn't left behind when the storage doesn't answer at that moment. */
export function deleteFilesJob(storage: StorageProvider): JobHandler {
  return async (payload) => {
    for (const key of filesPayload.parse(payload).keys) await storage.delete(key);
  };
}

/**
 * Deletes a rider and everything they left on the server (D-057).
 * `blocked`: the account was suspended or banned. Its data goes too, but number and block stay, or
 * deleting the account would be the way around a ban.
 */
export async function deleteAccount(
  prisma: PrismaClient,
  userId: string,
): Promise<'deleted' | 'blocked' | 'none'> {
  return prisma.$transaction(async (tx) => {
    // whatever else this rider is saving right now waits for this row, and then fails
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) return 'none';
    // their name belongs to what they did as staff
    if (user.role !== 'rider') throw conflict('staff_account');

    const files = await tx.$queryRaw<{ key: string }[]>`
      SELECT "photoKey" AS key FROM "RouteReview" WHERE "userId" = ${userId}::uuid AND "photoKey" IS NOT NULL
      UNION ALL
      SELECT "photoKey" FROM "PlaceReview" WHERE "userId" = ${userId}::uuid AND "photoKey" IS NOT NULL
      UNION ALL
      SELECT "audioKey" FROM "HazardReport" WHERE "reporterId" = ${userId}::uuid AND "audioKey" IS NOT NULL
      UNION ALL
      SELECT p."storageKey" FROM "PlaceClaimPhoto" p JOIN "PlaceClaim" c ON c.id = p."claimId"
        JOIN "BusinessMember" m ON m."businessId" = c."businessId" WHERE m."userId" = ${userId}::uuid`;
    if (files.length) await enqueue(tx, DELETE_FILES_JOB, { keys: files.map((f) => f.key) });

    // the log of moderation keeps what was decided and by whom, not the rider's text or position
    await tx.$executeRaw`
      UPDATE "AuditLog" SET before = NULL, after = NULL
      WHERE ("entityType" = 'User' AND "entityId" = ${userId})
        OR ("entityType" = 'Review' AND before->>'userId' = ${userId})
        OR ("entityType" = 'HazardReport' AND before->>'reporterId' = ${userId})
        OR ("entityType" = 'BusinessAccount' AND "entityId" IN
          (SELECT "businessId"::text FROM "BusinessMember" WHERE "userId" = ${userId}::uuid))
        OR ("entityType" IN ('PlaceClaim', 'ReviewReply', 'SponsorshipCampaign') AND before->>'businessId' IN
          (SELECT "businessId"::text FROM "BusinessMember" WHERE "userId" = ${userId}::uuid))`;
    // one owner per business today, so it closes with the account; its places stay, without an owner
    const bought = { business: { members: { some: { userId } } } };
    await tx.sponsorshipCampaign.deleteMany({ where: { ...bought, status: 'draft' } });
    // what was paid, when and for which place stays for the books, without who it was
    await tx.sponsorshipCampaign.updateMany({
      where: { ...bought, status: { in: ['pending_review', 'active', 'paused'] } },
      data: { status: 'ended' },
    });
    await tx.sponsorshipCampaign.updateMany({
      where: bought,
      data: { label: '', reason: null },
    });
    await tx.businessAccount.deleteMany({ where: { members: { some: { userId } } } });
    await tx.otpChallenge.deleteMany({ where: { phoneE164: user.phoneE164 } });
    // everything else hangs on this row and goes with it (ON DELETE CASCADE)
    await tx.user.delete({ where: { id: userId } });
    const blocked = user.status !== 'active';
    if (blocked)
      await tx.user.create({
        data: {
          id: user.id,
          phoneE164: user.phoneE164,
          status: user.status,
          statusReason: user.statusReason,
          createdAt: user.createdAt,
        },
      });
    await tx.auditLog.create({
      data: { action: 'account.delete', entityType: 'User', entityId: userId },
    });
    return blocked ? 'blocked' : 'deleted';
  });
}
