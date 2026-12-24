import type { Role, Subscription } from '@ride/shared';
import type { AppDeps } from '../deps';
import type { PrismaClient } from '../generated/prisma/client';

const DAYS = 30;

const current = (prisma: PrismaClient, userId: string) =>
  prisma.subscription.findFirst({
    where: { userId, status: { in: ['active', 'trialing'] }, periodEnd: { gt: new Date() } },
    orderBy: { periodEnd: 'desc' },
  });

/** Staff see everything they look after. */
export async function hasPremium(
  prisma: PrismaClient,
  who: { userId: string; role: Role } | undefined,
): Promise<boolean> {
  return !!who && (who.role !== 'rider' || !!(await current(prisma, who.userId)));
}

export function premium({ config, prisma }: Pick<AppDeps, 'config' | 'prisma'>) {
  const test = config.PAYMENT_PROVIDER === 'mock';
  const amountRial = config.PREMIUM_MONTHLY_RIAL;
  // production runs the mock in «fail» mode: payments are off, so nothing may be offered
  const works = test ? config.MOCK_PAYMENT_MODE === 'succeed' : amountRial > 0;
  const offer = works ? { plan: 'monthly' as const, amountRial, test } : null;

  return {
    offer,
    async state(userId: string): Promise<Subscription> {
      const s = await current(prisma, userId);
      return { active: !!s, until: s?.periodEnd.toISOString() ?? null, offer };
    },
    /** One paid checkout gives one month, also when two answers arrive at the same time. */
    async activate(c: { ref: string; userId: string; plan: string; provider: string }) {
      await prisma.$transaction(async (tx) => {
        const won = await tx.checkout.updateMany({
          where: { ref: c.ref, status: 'open' },
          data: { status: 'paid' },
        });
        if (!won.count) return;
        const last = await tx.subscription.findFirst({
          where: { userId: c.userId, status: 'active', periodEnd: { gt: new Date() } },
          orderBy: { periodEnd: 'desc' },
        });
        const periodStart = last?.periodEnd ?? new Date();
        await tx.subscription.create({
          data: {
            userId: c.userId,
            plan: c.plan,
            status: 'active',
            provider: c.provider,
            providerRef: c.ref,
            periodStart,
            periodEnd: new Date(periodStart.getTime() + DAYS * 86_400_000),
          },
        });
      });
    },
  };
}
