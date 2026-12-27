import {
  adEventBodySchema,
  adSchema,
  adSlotSchema,
  placeEventBodySchema,
  sponsoredEventBodySchema,
  sponsoredPlaceSchema,
} from '@ride/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { count, directAd, liveSponsors, PLACES, slotEnabled } from '../ads/repo';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { limitsOf } from '../lib/limits';
import { countPlaces } from '../sponsorship/repo';

const slotParams = z.object({ slot: adSlotSchema });
/** the same rider seeing the same ad again within a minute is one view */
const ONCE_PER_S = 60;
const COUNTER = { open: 'opens', call: 'calls', direction: 'directions' } as const;

/**
 * Ads for the static pages. The app asks us, never an ad network, and says only which slot it is.
 * We store totals per day; who saw what is not written down (a counter in Redis, by rider or by
 * address, forgets it after a minute).
 */
export const adsRoutes =
  ({ prisma, limiter, providers: { ads } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    // the web shows them to visitors without an account too
    app.addHook('preHandler', app.identify);
    const networkId = `network:${ads.name}`;

    /** staff looking at the app are not an audience */
    const fresh = async ({ auth, visitorIp }: FastifyRequest, key: string) =>
      (!auth || auth.role === 'rider') &&
      (await limiter.hit(`ad:${key}:${auth?.userId ?? visitorIp}`, 1, ONCE_PER_S)).allowed;

    app.get(
      '/ads/:slot',
      { schema: { tags: ['ads'], params: slotParams, response: { 200: adSchema.nullable() } } },
      async (req, reply) => {
        const { slot } = req.params;
        const send = (ad: z.infer<typeof adSchema> | null) =>
          reply.type('application/json').send(ad);
        if (!(await slotEnabled(prisma, slot))) return send(null);
        const direct = await directAd(prisma, slot);
        if (direct) return send(direct);
        try {
          const ad = await ads.fill(slot);
          return send(ad && { id: networkId, ...ad });
        } catch (e) {
          req.log.warn({ err: e, slot }, 'ad network failed');
          return send(null);
        }
      },
    );

    app.post(
      '/ads/:slot/events',
      {
        schema: {
          tags: ['ads'],
          params: slotParams,
          body: adEventBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        const { slot } = req.params;
        const { id, event } = req.body;
        const known =
          id === networkId ||
          (z.uuid().safeParse(id).success &&
            (await prisma.ad.count({ where: { id, slots: { has: slot } } })) > 0);
        if (!known) throw notFound();
        if (await fresh(req, `${slot}:${id}:${event}`)) await count(prisma, slot, [id], event);
        return reply.code(204).send(null);
      },
    );

    app.get(
      '/sponsored-places',
      {
        schema: {
          tags: ['ads'],
          summary: 'All places sponsored today; the app marks them in its offline results',
          response: { 200: z.array(sponsoredPlaceSchema) },
        },
      },
      async () => {
        const [list, { maxPerAnswer, maxInTop3 }] = await Promise.all([
          liveSponsors(prisma),
          limitsOf(prisma),
        ]);
        return list.map((s) => ({ ...s, maxPerAnswer, maxInTop3 }));
      },
    );

    app.post(
      '/sponsored-places/events',
      {
        schema: { tags: ['ads'], body: sponsoredEventBodySchema, response: { 204: z.null() } },
      },
      async (req, reply) => {
        const { event, ids } = req.body;
        const counted: string[] = [];
        for (const { placeId } of await liveSponsors(prisma, ids))
          if (await fresh(req, `${PLACES}:${placeId}:${event}`)) counted.push(placeId);
        await count(prisma, PLACES, counted, event);
        await countPlaces(prisma, counted, event === 'view' ? 'views' : 'opens');
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/places/:id/events',
      {
        schema: {
          tags: ['places'],
          summary: 'Counted per day for whoever looks after the place, without the visitor',
          params: z.object({ id: z.string().uuid() }),
          body: placeEventBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        const { id } = req.params;
        const { event } = req.body;
        if (await fresh(req, `place:${id}:${event}`))
          await countPlaces(prisma, [id], COUNTER[event]);
        return reply.code(204).send(null);
      },
    );
  };
