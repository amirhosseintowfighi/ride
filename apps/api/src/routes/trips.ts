import { randomBytes } from 'node:crypto';
import {
  planTripBodySchema,
  rerouteBodySchema,
  reroutedSchema,
  savedTripSchema,
  saveTripBodySchema,
  sharedTripSchema,
  tripPlanSchema,
  tripSummarySchema,
  type SavedTrip,
  type SharedTrip,
  type TripPlan,
  type TripSummary,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import type { PlannedTrip } from '../generated/prisma/client';
import { AppError, notFound, rateLimited, unauthorized } from '../lib/errors';
import { limitsOf } from '../lib/limits';
import { catalogueBike } from '../garage/bike';
import { planTrip, rerouteTrip } from '../trips/plan';
import { sharePage } from '../trips/sharePage';

/** a plan can be saved for a day after it was shown */
const PLAN_TTL_S = 24 * 3600;
/** planning calls paid or metered services */
const PLANS_PER_10_MIN = 30;
/** every request is one call to the routing service; a lost rider asks a few times a minute */
const REROUTES_PER_10_MIN = 30;
const MAX_TRIPS = 200;

const idParams = z.object({ id: z.string().uuid() });
const slugParams = z.object({ slug: z.string().regex(/^[\w-]{8,40}$/) });

const planOf = (t: PlannedTrip) => t.planSnapshot as unknown as TripPlan;
function summary(t: PlannedTrip): TripSummary {
  const plan = planOf(t);
  return {
    id: t.id,
    title: t.title ?? '',
    createdAt: t.createdAt.toISOString(),
    distanceM: plan.distanceM,
    durationS: plan.durationS,
    difficulty: plan.difficulty.score,
    shareSlug: t.shareSlug,
  };
}
const saved = (t: PlannedTrip): SavedTrip => ({ ...summary(t), plan: planOf(t) });

/** the id is random and only its maker has seen it, so a visitor can take the plan along to an account */
const planKey = (userId: string | undefined, planId: string) =>
  `plan:${userId ?? 'visitor'}:${planId}`;

/** Planning is open to visitors of the web panel; everything that is kept needs an account. */
const planRoute =
  ({ prisma, cache, limiter, providers }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('preHandler', app.identify);

    app.post(
      '/trips/plan',
      {
        schema: {
          tags: ['trips'],
          body: planTripBodySchema,
          response: { 200: tripPlanSchema },
        },
      },
      async (req) => {
        const userId = req.auth?.userId;
        const { bikeId, modelId } = req.body;
        if (bikeId && !userId) throw unauthorized('sign_in_for_garage');
        const allow = async (key: string, limit: number, windowS: number) => {
          const hit = await limiter.hit(`plan:${key}`, limit, windowS);
          if (!hit.allowed) throw rateLimited(hit.retryAfterS);
        };
        if (userId) await allow(userId, PLANS_PER_10_MIN, 600);
        else {
          // per address, and all of them together, so that nobody can run up the bill
          const { visitorPlansPer10Min, visitorPlansPerHour } = await limitsOf(prisma);
          await allow(`ip:${req.visitorIp}`, visitorPlansPer10Min, 600);
          await allow('visitors', visitorPlansPerHour, 3600);
        }
        const [rider, own, model] = await Promise.all([
          userId
            ? prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { weightKg: true } })
            : { weightKg: null },
          bikeId
            ? prisma.userMotorcycle.findFirst({
                where: { id: bikeId, userId, archivedAt: null },
                include: { model: true },
              })
            : null,
          modelId && !bikeId ? prisma.motorcycleModel.findUnique({ where: { id: modelId } }) : null,
        ]);
        if (bikeId ? !own : modelId && !model) throw notFound('bike_not_found');
        const bike = own ?? (model && catalogueBike(model));
        const plan = await planTrip(req.body, { prisma, providers, rider, bike });
        await cache.set(planKey(userId, plan.planId), JSON.stringify(plan), PLAN_TTL_S);
        return plan;
      },
    );
  };

const ownTripRoutes =
  ({ prisma, cache, limiter, providers }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('preHandler', app.authenticate);

    const findOwned = async (id: string, userId: string) => {
      const trip = await prisma.plannedTrip.findFirst({ where: { id, userId } });
      if (!trip) throw notFound('trip_not_found');
      return trip;
    };

    app.post(
      '/trips/reroute',
      {
        schema: {
          tags: ['trips'],
          summary: 'A new way to the destination during a ride: routing only, nothing is stored',
          body: rerouteBodySchema,
          response: { 200: reroutedSchema },
        },
      },
      async (req) => {
        const hit = await limiter.hit(`reroute:${req.auth!.userId}`, REROUTES_PER_10_MIN, 600);
        if (!hit.allowed) throw rateLimited(hit.retryAfterS);
        return rerouteTrip(req.body, providers);
      },
    );

    app.get(
      '/trips',
      { schema: { tags: ['trips'], response: { 200: z.array(tripSummarySchema) } } },
      async (req) => {
        const trips = await prisma.plannedTrip.findMany({
          where: { userId: req.auth!.userId },
          orderBy: { createdAt: 'desc' },
          take: MAX_TRIPS,
        });
        return trips.map(summary);
      },
    );

    app.get(
      '/trips/:id',
      {
        schema: {
          tags: ['trips'],
          summary: 'The whole plan: what the phone keeps for offline use',
          params: idParams,
          response: { 200: savedTripSchema },
        },
      },
      async (req) => saved(await findOwned(req.params.id, req.auth!.userId)),
    );

    app.put(
      '/trips/:id',
      {
        schema: {
          tags: ['trips'],
          summary: 'Save a plan that was just shown (client-made id, safe to repeat), or rename',
          params: idParams,
          body: saveTripBodySchema,
          response: { 200: savedTripSchema },
        },
      },
      async (req) => {
        const { id } = req.params;
        const { userId } = req.auth!;
        const { planId, title } = req.body;
        const existing = await prisma.plannedTrip.findUnique({ where: { id } });
        if (existing && existing.userId !== userId) throw notFound('trip_not_found');

        const cached =
          (await cache.get(planKey(userId, planId))) ??
          (await cache.get(planKey(undefined, planId)));
        const plan = cached ? (JSON.parse(cached) as TripPlan) : null;
        if (!plan && (!existing || planOf(existing).planId !== planId))
          throw new AppError(410, 'plan_expired');
        if (!existing && (await prisma.plannedTrip.count({ where: { userId } })) >= MAX_TRIPS)
          throw new AppError(409, 'too_many_trips');

        const data = {
          title,
          ...(plan && {
            waypoints: plan.waypoints,
            options: plan.options,
            planSnapshot: plan,
            userMotorcycleId: plan.fuel?.bikeId ?? null,
          }),
        };
        return saved(
          existing
            ? await prisma.plannedTrip.update({ where: { id }, data })
            : await prisma.plannedTrip.create({
                data: { ...data, id, userId, waypoints: plan!.waypoints, options: plan!.options },
              }),
        );
      },
    );

    app.delete(
      '/trips/:id',
      { schema: { tags: ['trips'], params: idParams, response: { 204: z.null() } } },
      async (req, reply) => {
        const trip = await findOwned(req.params.id, req.auth!.userId);
        await prisma.plannedTrip.delete({ where: { id: trip.id } });
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/trips/:id/share',
      {
        schema: {
          tags: ['trips'],
          params: idParams,
          response: { 200: z.object({ slug: z.string() }) },
        },
      },
      async (req) => {
        const trip = await findOwned(req.params.id, req.auth!.userId);
        const slug = trip.shareSlug ?? randomBytes(12).toString('base64url');
        if (!trip.shareSlug)
          await prisma.plannedTrip.update({ where: { id: trip.id }, data: { shareSlug: slug } });
        return { slug };
      },
    );

    app.delete(
      '/trips/:id/share',
      { schema: { tags: ['trips'], params: idParams, response: { 204: z.null() } } },
      async (req, reply) => {
        const trip = await findOwned(req.params.id, req.auth!.userId);
        await prisma.plannedTrip.update({ where: { id: trip.id }, data: { shareSlug: null } });
        return reply.code(204).send(null);
      },
    );
  };

export const tripRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma } = deps;
    await app.register(planRoute(deps));
    await app.register(ownTripRoutes(deps));

    const findShared = async (shareSlug: string): Promise<SharedTrip> => {
      const trip = await prisma.plannedTrip.findUnique({ where: { shareSlug } });
      if (!trip) throw notFound('trip_not_found');
      // parse drops everything that is not in the public schema
      return sharedTripSchema.parse({ ...planOf(trip), title: trip.title ?? '' });
    };

    app.get(
      '/shared/trips/:slug',
      { schema: { tags: ['trips'], params: slugParams, response: { 200: sharedTripSchema } } },
      async (req) => findShared(req.params.slug),
    );

    app.get(
      '/t/:slug',
      { schema: { tags: ['trips'], summary: 'Share page (HTML)', params: slugParams } },
      async (req, reply) => {
        // phones share this address; the web panel has the better page for it
        if (deps.config.WEB_URL)
          return reply.redirect(new URL(`/t/${req.params.slug}`, deps.config.WEB_URL).href, 302);
        const trip = await findShared(req.params.slug);
        return reply
          .type('text/html; charset=utf-8')
          .header(
            'content-security-policy',
            "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          )
          .header('x-robots-tag', 'noindex')
          .header('referrer-policy', 'no-referrer')
          .send(sharePage(trip));
      },
    );
  };
