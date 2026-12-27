import {
  adBodySchema,
  adminAdSchema,
  adPlacementBodySchema,
  adsOverviewSchema,
  adSlotSchema,
  sponsorshipBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { adData, adminAd, adsOverview, days, isoDay } from '../../ads/repo';
import type { AppDeps } from '../../deps';
import type { Prisma } from '../../generated/prisma/client';
import { notFound } from '../../lib/errors';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';
import { checkRoom, refuseEmergency, regionOf } from '../../sponsorship/repo';

const idParams = z.object({ id: z.string().uuid() });
const placement = z.object({ slot: adSlotSchema, enabled: z.boolean() });

type SponsorRow = Prisma.SponsorshipCampaignGetPayload<object>;
const forAudit = (s: SponsorRow | null) =>
  s && { label: s.label, startsOn: isoDay(s.startsOn), endsOn: isoDay(s.endsOn) };

/** set by staff: no business, no price, one per place */
const byHand = (placeId: string) => ({ placeId, priceToman: null });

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
        config: audit('sponsorship.set', 'Place'),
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
          refuseEmergency(place.categoryKey);
          const before = await tx.sponsorshipCampaign.findFirst({ where: byHand(placeId) });
          const data = {
            label: req.body.label,
            ...days(req.body),
            days: (Date.parse(req.body.endsOn) - Date.parse(req.body.startsOn)) / 86_400_000 + 1,
            regionKey: await regionOf(tx, placeId),
          };
          await checkRoom(tx, { placeId, ...data }, before?.id);
          const row = before
            ? await tx.sponsorshipCampaign.update({ where: { id: before.id }, data })
            : await tx.sponsorshipCampaign.create({
                data: { placeId, placeName: place.name, status: 'active', ...data },
              });
          const after = forAudit(row)!;
          return { result: after, entityId: placeId, before: forAudit(before), after };
        }),
    );

    app.delete(
      '/admin/places/:id/sponsorship',
      {
        preHandler: canWrite,
        config: audit('sponsorship.remove', 'Place'),
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const before = await tx.sponsorshipCampaign.findFirst({ where: byHand(req.params.id) });
          if (!before) throw notFound();
          await tx.sponsorshipCampaign.delete({ where: { id: before.id } });
          return { result: null, entityId: req.params.id, before: forAudit(before) };
        });
        return reply.code(204).send(null);
      },
    );
  };
