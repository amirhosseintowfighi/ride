import { rideTotalsBodySchema } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { TODAY } from '../lib/day';
import { notFound } from '../lib/errors';

/** The numbers the dashboard counts: ride totals of riders who agreed, and routes taken. */
export const usageRoutes =
  ({ prisma }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('preHandler', app.authenticate);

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
        // staff trying a route out is not popularity
        if (req.auth!.role === 'rider')
          await prisma.$executeRaw`INSERT INTO "RouteStart" ("routeId", "userId", day)
            VALUES (${r.id}::uuid, ${req.auth!.userId}::uuid, ${TODAY}) ON CONFLICT DO NOTHING`;
        return reply.code(204).send(null);
      },
    );
  };
