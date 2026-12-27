import { DEFAULT_CAPS, type SponsorshipCaps } from '@ride/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

export const capsOf = async (
  db: PrismaClient | Prisma.TransactionClient,
): Promise<SponsorshipCaps> => {
  const row = await db.sponsorshipCaps.findUnique({ where: { id: 1 } });
  return row ? { maxPerAnswer: row.maxPerAnswer, maxPerRegion: row.maxPerRegion } : DEFAULT_CAPS;
};
