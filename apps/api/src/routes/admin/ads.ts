import {
  adBodySchema,
  adminAdSchema,
  adPlacementBodySchema,
  adsOverviewSchema,
  adSlotSchema,
  EMERGENCY_CATEGORIES,
  sponsorshipBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { adData, adminAd, adsOverview, days, isoDay } from '../../ads/repo';
import type { AppDeps } from '../../deps';
import type { Prisma } from '../../generated/prisma/client';
import { AppError, notFound } from '../../lib/errors';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';

const idParams = z.object({ id: z.string().uuid() });
const placement = z.object({ slot: adSlotSchema, enabled: z.boolean() });

type SponsorRow = Prisma.SponsoredPlaceGetPayload<object>;
const forAudit = (s: SponsorRow | null) =>
  s && { label: s.label, startsOn: isoDay(s.startsOn), endsOn: isoDay(s.endsOn) };

/** Ad slots, ads sold directly, and sponsored places. */
export const adminAdsRoutes =
  ({ prisma, providers }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const canWrite = requirePermission('ads:write');
    const audit = (action: string, entityType: string) => ({ audit: { action, entityType } });

    app.get(
      '/admin/ads',
      { schema: { tags: ['admin'], response: { 200: adsOverviewSchema } } },
      async () => adsOverview(prisma, providers.ads.name),
    );

    app.put(
      '/admin/ad-slots/:slot',
      {
        preHandler: canWrite,
        config: audit('adSlot.set', 'AdPlacement'),
        schema: {
          tags: ['admin'],
          params: z.object({ slot: adSlotSchema }),
          body: adPlacementBodySchema,
          response: { 200: placement },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const { slot } = req.params;
          const { enabled } = req.body;
          const before = await tx.adPlacement.findUnique({ where: { slot } });
          await tx.adPlacement.upsert({
            where: { slot },
            create: { slot, enabled },
            update: { enabled },
          });
          return { result: { slot, enabled }, entityId: slot, before, after: { slot, enabled } };
        }),
    );

    app.post(
      '/admin/ads',
      {
        preHandler: canWrite,
        config: audit('ad.create', 'Ad'),
        schema: { tags: ['admin'], body: adBodySchema, response: { 201: adminAdSchema } },
      },
      async (req, reply) => {
        const ad = await audited(req, prisma, async (tx) => {
          const row = await tx.ad.create({ data: adData(req.body) });
          return { result: adminAd(row), entityId: row.id, after: row };
        });
        return reply.code(201).send(ad);
      },
    );

    app.put(
      '/admin/ads/:id',
      {
        preHandler: canWrite,
        config: audit('ad.update', 'Ad'),
        schema: {
          tags: ['admin'],
          params: idParams,
          body: adBodySchema,
          response: { 200: adminAdSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const before = await tx.ad.findUnique({ where: req.params });
          if (!before) throw notFound();
          const after = await tx.ad.update({ where: req.params, data: adData(req.body) });
          return { result: adminAd(after), entityId: after.id, before, after };
        }),
    );

    app.delete(
      '/admin/ads/:id',
      {
        preHandler: canWrite,
        config: audit('ad.delete', 'Ad'),
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const before = await tx.ad.findUnique({ where: req.params });
          if (!before) throw notFound();
          await tx.ad.delete({ where: req.params });
          return { result: null, entityId: before.id, before };
        });
        return reply.code(204).send(null);
      },
    );

    app.put(
      '/admin/places/:id/sponsorship',
      {
        preHandler: canWrite,
        config: audit('sponsorship.set', 'SponsoredPlace'),
        schema: {
          tags: ['admin'],
          params: idParams,
          body: sponsorshipBodySchema,
          response: {
            200: z.object({ label: z.string(), startsOn: z.string(), endsOn: z.string() }),
          },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const placeId = req.params.id;
          const place = await tx.place.findUnique({ where: { id: placeId } });
          if (!place) throw notFound();
          if (EMERGENCY_CATEGORIES.includes(place.categoryKey))
            throw new AppError(400, 'emergency_place');
          const before = await tx.sponsoredPlace.findUnique({ where: { placeId } });
          const data = { label: req.body.label, ...days(req.body) };
          const row = await tx.sponsoredPlace.upsert({
            where: { placeId },
            create: { placeId, ...data },
            update: data,
          });
          const after = forAudit(row)!;
          return { result: after, entityId: placeId, before: forAudit(before), after };
        }),
    );

    app.delete(
      '/admin/places/:id/sponsorship',
      {
        preHandler: canWrite,
        config: audit('sponsorship.remove', 'SponsoredPlace'),
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const where = { placeId: req.params.id };
          const before = await tx.sponsoredPlace.findUnique({ where });
          if (!before) throw notFound();
          await tx.sponsoredPlace.delete({ where });
          return { result: null, entityId: before.placeId, before: forAudit(before) };
        });
        return reply.code(204).send(null);
      },
    );
  };
