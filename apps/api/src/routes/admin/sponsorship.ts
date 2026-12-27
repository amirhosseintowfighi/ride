import {
  adminCampaignPageSchema,
  adminSponsorshipSchema,
  campaignActionBodySchema,
  campaignStatusSchema,
  packageBodySchema,
  packageSchema,
  sponsorshipCapsSchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { isoDay } from '../../ads/repo';
import type { AppDeps } from '../../deps';
import { notFound } from '../../lib/errors';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';
import { capsOf } from '../../sponsorship/caps';
import {
  adminCampaigns,
  decideCampaign,
  lockCampaign,
  packagesOf,
  revenue,
} from '../../sponsorship/repo';

const PAGE = 20;
const idParams = z.object({ id: z.string().uuid() });

/** Packages, caps, and the campaigns businesses have paid for. */
export const adminSponsorshipRoutes =
  ({ prisma, providers: { payment } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    // money: not for moderators, not even to read
    app.addHook('preHandler', requirePermission('ads:write'));
    const audit = (action: string, entityType: string) => ({ audit: { action, entityType } });

    app.get(
      '/admin/sponsorship',
      { schema: { tags: ['admin'], response: { 200: adminSponsorshipSchema } } },
      async () => {
        const [packages, caps, sum] = await Promise.all([
          packagesOf(prisma),
          capsOf(prisma),
          revenue(prisma),
        ]);
        return { payment: payment.name, packages, caps, revenue: sum };
      },
    );

    app.put(
      '/admin/sponsorship/caps',
      {
        config: audit('sponsorshipCaps.set', 'SponsorshipCaps'),
        schema: {
          tags: ['admin'],
          body: sponsorshipCapsSchema,
          response: { 200: sponsorshipCapsSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const before = await capsOf(tx);
          await tx.sponsorshipCaps.upsert({
            where: { id: 1 },
            create: { id: 1, ...req.body },
            update: req.body,
          });
          return { result: req.body, entityId: '1', before, after: req.body };
        }),
    );

    app.post(
      '/admin/sponsorship/packages',
      {
        config: audit('package.create', 'SponsorshipPackage'),
        schema: { tags: ['admin'], body: packageBodySchema, response: { 201: packageSchema } },
      },
      async (req, reply) => {
        const p = await audited(req, prisma, async (tx) => {
          const row = await tx.sponsorshipPackage.create({ data: req.body });
          return { result: { ...req.body, id: row.id }, entityId: row.id, after: row };
        });
        return reply.code(201).send(p);
      },
    );

    app.put(
      '/admin/sponsorship/packages/:id',
      {
        config: audit('package.update', 'SponsorshipPackage'),
        schema: {
          tags: ['admin'],
          params: idParams,
          body: packageBodySchema,
          response: { 200: packageSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const before = await tx.sponsorshipPackage.findUnique({ where: req.params });
          if (!before) throw notFound();
          const after = await tx.sponsorshipPackage.update({ where: req.params, data: req.body });
          return { result: { ...req.body, id: after.id }, entityId: after.id, before, after };
        }),
    );

    app.get(
      '/admin/campaigns',
      {
        schema: {
          tags: ['admin'],
          querystring: z.object({
            id: z.string().uuid().optional(),
            status: campaignStatusSchema.optional(),
            page: z.coerce.number().int().min(1).default(1),
          }),
          response: { 200: adminCampaignPageSchema },
        },
      },
      async ({ query: q }) => ({
        ...(await adminCampaigns(prisma, q, (q.page - 1) * PAGE, PAGE)),
        page: q.page,
        pageSize: PAGE,
      }),
    );

    app.post(
      '/admin/campaigns/:id/action',
      {
        config: audit('campaign.decide', 'SponsorshipCampaign'),
        schema: {
          tags: ['admin'],
          params: idParams,
          body: campaignActionBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const c = await lockCampaign(tx, req.params.id);
          if (!c || c.priceToman === null) throw notFound();
          const reason = 'reason' in req.body ? req.body.reason : null;
          const after = await decideCampaign(tx, c, req.body.action, reason, req.auth!.userId);
          const log = (x: typeof after) => ({
            businessId: x.businessId,
            placeName: x.placeName,
            status: x.status,
            reason: x.reason,
            startsOn: isoDay(x.startsOn),
            endsOn: isoDay(x.endsOn),
          });
          return { result: null, entityId: c.id, before: log(c), after: log(after) };
        });
        return reply.code(204).send(null);
      },
    );
  };
