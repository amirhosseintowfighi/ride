import { DEFAULT_LIMITS, type Limits } from '@ride/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

export async function limitsOf(db: PrismaClient | Prisma.TransactionClient): Promise<Limits> {
  const row = await db.limits.findUnique({ where: { id: 1 }, omit: { id: true } });
  return row ?? DEFAULT_LIMITS;
}
