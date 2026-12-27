import {
  adminCampaignPageSchema,
  adminSponsorshipSchema,
  campaignActionBodySchema,
  campaignStatusSchema,
  packageBodySchema,
  packageSchema,
  limitsSchema,
  refundBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { isoDay } from '../../ads/repo';
import type { AppDeps } from '../../deps';
import { conflict, notFound } from '../../lib/errors';
import { limitsOf } from '../../lib/limits';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';
import {
  adminCampaigns,
  decideCampaign,
  lockCampaign,
  openRefunds,
  packagesOf,
  revenue,
} from '../../sponsorship/repo';

const PAGE = 20;
const idParams = z.object({ id: z.string().uuid() });

/** Packages, limits, and the campaigns businesses have paid for. */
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
        const [packages, limits, sum, open] = await Promise.all([
          packagesOf(prisma),
          limitsOf(prisma),
          revenue(prisma),
          openRefunds(prisma),
        ]);
        return { payment: payment.name, packages, limits, revenue: sum, openRefunds: open };
      },
    );

    app.put(
      '/admin/limits',
      {
        config: audit('limits.set', 'Limits'),
        schema: {
          tags: ['admin'],
          body: limitsSchema,
          response: { 200: limitsSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const before = await limitsOf(tx);
          await tx.limits.upsert({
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
            openRefund: z.literal('1').optional(),
            page: z.coerce.number().int().min(1).default(1),
          }),
          response: { 200: adminCampaignPageSchema },
        },
      },
      async ({ query: q }) => ({
        ...(await adminCampaigns(
          prisma,
          { ...q, openRefund: !!q.openRefund },
          (q.page - 1) * PAGE,
          PAGE,
        )),
        page: q.page,
        pageSize: PAGE,
      }),
    );

    app.post(
      '/admin/campaigns/:id/refund',
      {
        config: audit('campaign.refund', 'SponsorshipCampaign'),
        schema: {
          tags: ['admin'],
          summary: 'The money was given back by hand, in the panel of the provider',
          params: idParams,
          body: refundBodySchema,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const c = await lockCampaign(tx, req.params.id);
          if (!c) throw notFound();
          // not while the job is sending it
          const p = await tx.sponsorshipPayment.findFirst({
            where: { campaignId: c.id, status: 'paid', refund: { in: ['due', 'check'] } },
          });
          const { reference } = req.body;
          const { count } = await tx.sponsorshipPayment.updateMany({
            where: { id: p?.id ?? c.id, refund: p?.refund },
            data: { refund: 'done', refundReference: reference, refundedAt: new Date() },
          });
          if (!p || !count) throw conflict('nothing_to_refund');
          const log = { businessId: c.businessId, amountToman: p.amountToman };
          return {
            result: null,
            entityId: c.id,
            before: { ...log, refund: p.refund },
            after: { ...log, refund: 'done', reference },
          };
        });
        return reply.code(204).send(null);
      },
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
