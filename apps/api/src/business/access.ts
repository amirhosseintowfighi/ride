import type { FastifyRequest } from 'fastify';
import type { BusinessAccount, PrismaClient } from '../generated/prisma/client';
import { forbidden, notFound, rateLimited } from '../lib/errors';
import type { RateLimiter } from '../lib/rateLimiter';

const CHANGES_PER_HOUR = 60;

/** Who may do what under /business. */
export function businessAccess(prisma: PrismaClient, limiter: RateLimiter) {
  const mine = async (req: FastifyRequest) =>
    (
      await prisma.businessMember.findUnique({
        where: { userId: req.auth!.userId },
        include: { business: true },
      })
    )?.business ?? null;
  return {
    mine,
    async limitChanges(req: FastifyRequest) {
      if (req.method === 'GET') return;
      // staff decide about these; nobody may do both
      if (req.auth!.role !== 'rider') throw forbidden('staff_account');
      const hit = await limiter.hit(`business:${req.auth!.userId}`, CHANGES_PER_HOUR, 3600);
      if (!hit.allowed) throw rateLimited(hit.retryAfterS);
    },
    /** `approved`: also needs the go-ahead of staff */
    async active(req: FastifyRequest, approved = false): Promise<BusinessAccount> {
      const b = await mine(req);
      if (!b) throw notFound('no_business');
      if (b.status === 'rejected' || b.status === 'suspended')
        throw forbidden(`business_${b.status}`);
      if (approved && b.status !== 'approved') throw forbidden('business_pending');
      return b;
    },
    async ownPlace(businessId: string, id: string) {
      const place = await prisma.place.findFirst({ where: { id, businessId } });
      if (!place) throw forbidden('not_your_place');
      return place;
    },
  };
}
