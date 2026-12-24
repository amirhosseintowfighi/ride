import { checkoutSchema, rideTotalsBodySchema, subscriptionSchema } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { TODAY } from '../lib/day';
import { AppError, forbidden, notFound } from '../lib/errors';
import { hasPremium, premium } from '../premium/service';

const PLAN = 'monthly';
const refParams = z.object({ ref: z.string().max(200) });

export const premiumRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma, providers } = deps;
    const { offer, state, activate } = premium(deps);
    app.addHook('preHandler', app.authenticate);

    app.get(
      '/me/subscription',
      { schema: { tags: ['premium'], response: { 200: subscriptionSchema } } },
      async (req) => state(req.auth!.userId),
    );

    app.post(
      '/me/subscription/offer-seen',
      {
        schema: {
          tags: ['premium'],
          summary: 'The rider saw the offer (first step of the funnel)',
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        await prisma.$executeRaw`INSERT INTO "PremiumOffer" ("userId", day)
          VALUES (${req.auth!.userId}::uuid, ${TODAY}) ON CONFLICT DO NOTHING`;
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/me/subscription/checkout',
      { schema: { tags: ['premium'], response: { 201: checkoutSchema } } },
      async (req, reply) => {
        if (!offer) throw new AppError(409, 'payments_disabled');
        const userId = req.auth!.userId;
        const { providerRef, redirectUrl } = await providers.payment.createCheckout({
          userId,
          plan: PLAN,
          amountRial: offer.amountRial,
          callbackUrl: 'ride://premium',
        });
        await prisma.checkout.create({
          data: {
            ref: providerRef,
            userId,
            plan: PLAN,
            provider: providers.payment.name,
            amountRial: offer.amountRial,
          },
        });
        return reply.code(201).send({ ref: providerRef, redirectUrl });
      },
    );

    app.post(
      '/me/subscription/checkout/:ref/verify',
      {
        schema: { tags: ['premium'], params: refParams, response: { 200: subscriptionSchema } },
      },
      async (req) => {
        const userId = req.auth!.userId;
        const c = await prisma.checkout.findFirst({ where: { ref: req.params.ref, userId } });
        if (!c || c.provider !== providers.payment.name) throw notFound();
        if (c.status === 'open') {
          const v = await providers.payment.verify(c.ref, c.amountRial);
          if (v.status === 'failed') {
            await prisma.checkout.update({ where: { ref: c.ref }, data: { status: 'failed' } });
            throw new AppError(402, 'payment_failed');
          }
          if (v.amountRial !== c.amountRial) throw new AppError(402, 'payment_failed');
          await activate(c);
        } else if (c.status === 'failed') throw new AppError(402, 'payment_failed');
        return state(userId);
      },
    );

    // ── numbers for the dashboard ──

    app.put(
      '/me/ride-totals/:id',
      {
        schema: {
          tags: ['me'],
          summary: 'Totals of one ride, from a rider who agreed. No position.',
          params: z.object({ id: z.string().uuid() }),
          body: rideTotalsBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        const { day, distanceM, movingS } = req.body;
        await prisma.$executeRaw`INSERT INTO "RideTotal" (id, "userId", day, "distanceM", "movingS")
          VALUES (${req.params.id}::uuid, ${req.auth!.userId}::uuid, ${day}::date, ${distanceM}, ${movingS})
          ON CONFLICT ("userId", id) DO UPDATE SET day = EXCLUDED.day,
            "distanceM" = EXCLUDED."distanceM", "movingS" = EXCLUDED."movingS"`;
        return reply.code(204).send(null);
      },
    );

    app.delete(
      '/me/ride-totals',
      {
        schema: {
          tags: ['me'],
          summary: 'The rider no longer agrees: forget all their totals',
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        await prisma.rideTotal.deleteMany({ where: { userId: req.auth!.userId } });
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/routes/:id/start',
      {
        schema: {
          tags: ['routes'],
          summary: 'The rider takes this route to the planner',
          params: z.object({ id: z.string().uuid() }),
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        const r = await prisma.route.findFirst({
          where: { id: req.params.id, status: 'published' },
        });
        if (!r) throw notFound();
        if (r.premium && !(await hasPremium(prisma, req.auth!)))
          throw forbidden('premium_required');
        // staff trying a route out is not popularity
        if (req.auth!.role === 'rider')
          await prisma.$executeRaw`INSERT INTO "RouteStart" ("routeId", "userId", day)
            VALUES (${r.id}::uuid, ${req.auth!.userId}::uuid, ${TODAY}) ON CONFLICT DO NOTHING`;
        return reply.code(204).send(null);
      },
    );
  };
