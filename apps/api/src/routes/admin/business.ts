import {
  adminBusinessPageSchema,
  adminClaimPageSchema,
  adminReplyPageSchema,
  businessStatusBodySchema,
  businessStatusSchema,
  decideClaimBodySchema,
  moderationSchema,
  type BusinessStatus,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { adminBusinesses, adminClaims, decideClaim, replyQueue } from '../../business/repo';
import { DECISION_SMS_JOB } from '../../business/sms';
import type { AppDeps } from '../../deps';
import { enqueue } from '../../jobs/queue';
import { conflict, notFound } from '../../lib/errors';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';

const PAGE = 20;
const page = z.coerce.number().int().min(1).default(1);
const id = z.string().uuid().optional();
const idParams = z.object({ id: z.string().uuid() });
const none = { 204: z.null() };
/** from which states a business can get into this one */
const FROM: Record<Exclude<BusinessStatus, 'pending'>, BusinessStatus[]> = {
  approved: ['pending', 'rejected', 'suspended'],
  rejected: ['pending'],
  suspended: ['approved'],
};

/** Businesses, their requests about places, and their answers to reviews. */
export const adminBusinessRoutes =
  ({ prisma, providers: { storage } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const canReview = requirePermission('business:review');
    const canModerate = requirePermission('content:moderate');

    app.get(
      '/admin/businesses',
      {
        preHandler: canReview,
        schema: {
          tags: ['admin'],
          querystring: z.object({ id, status: businessStatusSchema.optional(), page }),
          response: { 200: adminBusinessPageSchema },
        },
      },
      async ({ query: q }) => ({
        ...(await adminBusinesses(
          prisma,
          { id: q.id, status: q.status },
          (q.page - 1) * PAGE,
          PAGE,
        )),
        page: q.page,
        pageSize: PAGE,
      }),
    );

    app.post(
      '/admin/businesses/:id/status',
      {
        preHandler: canReview,
        config: { audit: { action: 'business.status', entityType: 'BusinessAccount' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: businessStatusBodySchema,
          response: none,
        },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const { id } = req.params;
          const { status } = req.body;
          const statusReason = req.body.status === 'approved' ? null : req.body.reason;
          await tx.$queryRaw`SELECT 1 FROM "BusinessAccount" WHERE id = ${id}::uuid FOR UPDATE`;
          const b = await tx.businessAccount.findUnique({ where: { id } });
          if (!b) throw notFound();
          if (!FROM[status].includes(b.status)) throw conflict('wrong_status');
          await tx.businessAccount.update({ where: { id }, data: { status, statusReason } });
          await enqueue(tx, DECISION_SMS_JOB, { business: id });
          return {
            result: null,
            entityId: id,
            // no phone number in the log
            before: { name: b.name, status: b.status, statusReason: b.statusReason },
            after: { name: b.name, status, statusReason },
          };
        });
        return reply.code(204).send(null);
      },
    );

    app.get(
      '/admin/place-claims',
      {
        preHandler: canReview,
        schema: {
          tags: ['admin'],
          querystring: z.object({ id, status: moderationSchema.optional(), page }),
          response: { 200: adminClaimPageSchema },
        },
      },
      async ({ query: q }) => ({
        ...(await adminClaims(prisma, { id: q.id, status: q.status }, (q.page - 1) * PAGE, PAGE)),
        page: q.page,
        pageSize: PAGE,
      }),
    );

    app.get(
      '/admin/claim-photos/:id/file',
      { preHandler: canReview, schema: { tags: ['admin'], params: idParams } },
      async (req, reply) => {
        const p = await prisma.placeClaimPhoto.findUnique({ where: { id: req.params.id } });
        const body = p && (await storage.getStream(p.storageKey));
        if (!body) throw notFound();
        return reply.type('image/jpeg').header('cache-control', 'private, no-store').send(body);
      },
    );

    app.post(
      '/admin/place-claims/:id/decision',
      {
        preHandler: canReview,
        config: { audit: { action: 'claim.decide', entityType: 'PlaceClaim' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: decideClaimBodySchema,
          response: none,
        },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const { id } = req.params;
          const { decision, version } = req.body;
          const reason = req.body.decision === 'rejected' ? req.body.reason : null;
          await tx.$queryRaw`SELECT 1 FROM "PlaceClaim" WHERE id = ${id}::uuid FOR UPDATE`;
          const c = await tx.placeClaim.findUnique({
            where: { id },
            include: { photos: true, business: true },
          });
          if (!c) throw notFound();
          if (c.status !== 'pending') throw conflict('claim_decided');
          if (c.updatedAt.toISOString() !== version) throw conflict('claim_changed');
          await decideClaim(tx, c, { decision, reason, by: req.auth!.userId });
          const { placeId } = await tx.placeClaim.findUniqueOrThrow({ where: { id } });
          const { kind, businessId, fields } = c;
          return {
            result: null,
            entityId: id,
            before: { kind, businessId, placeId: c.placeId, status: c.status },
            after: { kind, businessId, placeId, status: decision, reason, fields },
          };
        });
        return reply.code(204).send(null);
      },
    );

    app.get(
      '/admin/review-replies',
      {
        schema: {
          tags: ['admin'],
          querystring: z.object({
            moderation: moderationSchema.default('pending'),
            placeId: id,
            page,
          }),
          response: { 200: adminReplyPageSchema },
        },
      },
      async ({ query: q }) => ({
        ...(await replyQueue(prisma, q, (q.page - 1) * PAGE, PAGE)),
        page: q.page,
        pageSize: PAGE,
      }),
    );

    app.post(
      '/admin/review-replies/:id/moderation',
      {
        preHandler: canModerate,
        config: { audit: { action: 'reply.moderate', entityType: 'ReviewReply' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: decideClaimBodySchema,
          response: none,
        },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const { id } = req.params;
          const { decision, version } = req.body;
          await tx.$queryRaw`SELECT 1 FROM "ReviewReply" WHERE id = ${id}::uuid FOR UPDATE`;
          const before = await tx.reviewReply.findUnique({ where: { id } });
          if (!before) throw notFound();
          if (before.updatedAt.toISOString() !== version) throw conflict('reply_changed');
          const after = await tx.reviewReply.update({
            where: { id },
            data: {
              moderation: decision,
              rejectReason: req.body.decision === 'rejected' ? req.body.reason : null,
              moderatedBy: req.auth!.userId,
              moderatedAt: new Date(),
            },
          });
          return { result: null, entityId: id, before, after };
        });
        return reply.code(204).send(null);
      },
    );
  };
