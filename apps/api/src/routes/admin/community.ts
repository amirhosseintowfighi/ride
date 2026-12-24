import {
  adminHazardSchema,
  adminUserSchema,
  analyticsSchema,
  auditEntrySchema,
  moderateHazardBodySchema,
  normalizeIranMobile,
  pageSchema,
  userStatusBodySchema,
  userStatusSchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { analytics } from '../../analytics/repo';
import type { AppDeps } from '../../deps';
import type { Prisma } from '../../generated/prisma/client';
import { adminHazard, hazardQueue } from '../../hazards/repo';
import { conflict, forbidden, notFound } from '../../lib/errors';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';

const idParams = z.object({ id: z.string().uuid() });
const page = z.coerce.number().int().min(1).default(1);
const PAGE = 30;

const userSelect = {
  id: true,
  phoneE164: true,
  displayName: true,
  role: true,
  status: true,
  statusReason: true,
  createdAt: true,
  _count: { select: { hazards: true, routeReviews: true, placeReviews: true } },
} satisfies Prisma.UserSelect;
const toUser = ({
  _count: n,
  createdAt,
  ...u
}: Prisma.UserGetPayload<{ select: typeof userSelect }>) => ({
  ...u,
  createdAt: createdAt.toISOString(),
  hazards: n.hazards,
  reviews: n.routeReviews + n.placeReviews,
});

/** Hazard moderation, rider accounts, the audit log and the dashboard numbers. */
export const adminCommunityRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma, providers } = deps;
    const manageUsers = requirePermission('users:manage');

    app.get(
      '/admin/hazards',
      {
        schema: {
          tags: ['admin'],
          querystring: z.object({
            state: z.enum(['waiting', 'live', 'rejected']).default('waiting'),
            page,
          }),
          response: { 200: pageSchema(adminHazardSchema) },
        },
      },
      async ({ query: q }) => ({
        ...(await hazardQueue(prisma, q.state, (q.page - 1) * PAGE, PAGE)),
        page: q.page,
        pageSize: PAGE,
      }),
    );

    app.get(
      '/admin/media/hazards/:id',
      { schema: { tags: ['admin'], params: idParams } },
      async (req, reply) => {
        const h = await prisma.hazardReport.findUnique({ where: { id: req.params.id } });
        const body = h?.audioKey ? await providers.storage.getStream(h.audioKey) : null;
        if (!body) throw notFound();
        return reply.type('audio/mp4').header('cache-control', 'private, no-store').send(body);
      },
    );

    app.post(
      '/admin/hazards/:id/moderation',
      {
        preHandler: requirePermission('content:moderate'),
        config: { audit: { action: 'hazard.moderate', entityType: 'HazardReport' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: moderateHazardBodySchema,
          response: { 200: adminHazardSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const { id } = req.params;
          const { decision, hasAudio } = req.body;
          await tx.$queryRaw`SELECT 1 FROM "HazardReport" WHERE id = ${id}::uuid FOR UPDATE`;
          const before = await adminHazard(tx, id);
          if (!before) throw notFound();
          if (before.hasAudio !== hasAudio) throw conflict('hazard_changed');
          await tx.hazardReport.update({
            where: { id },
            data: { moderation: decision, moderatedAt: new Date(), moderatedBy: req.auth!.userId },
          });
          const after = (await adminHazard(tx, id))!;
          return { result: after, entityId: id, before, after };
        }),
    );

    app.get(
      '/admin/users',
      {
        preHandler: manageUsers,
        schema: {
          tags: ['admin'],
          querystring: z.object({
            q: z.string().trim().max(80).optional(),
            status: userStatusSchema.optional(),
            page,
          }),
          response: { 200: pageSchema(adminUserSchema) },
        },
      },
      async ({ query: q }) => {
        const phone = q.q ? normalizeIranMobile(q.q) : null;
        const where: Prisma.UserWhereInput = {
          ...(q.status && { status: q.status }),
          ...(q.q &&
            (phone
              ? { phoneE164: phone }
              : { displayName: { contains: q.q, mode: 'insensitive' as const } })),
        };
        const [items, total] = await Promise.all([
          prisma.user.findMany({
            where,
            select: userSelect,
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip: (q.page - 1) * PAGE,
            take: PAGE,
          }),
          prisma.user.count({ where }),
        ]);
        return { items: items.map(toUser), total, page: q.page, pageSize: PAGE };
      },
    );

    app.post(
      '/admin/users/:id/status',
      {
        preHandler: manageUsers,
        config: { audit: { action: 'user.status', entityType: 'User' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: userStatusBodySchema,
          response: { 200: adminUserSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const { id } = req.params;
          const { status } = req.body;
          const statusReason = req.body.status === 'active' ? null : req.body.reason;
          const before = await tx.user.findUnique({ where: { id }, select: userSelect });
          if (!before) throw notFound();
          // also covers yourself: someone must always be able to undo this
          if (before.role === 'superadmin') throw forbidden('superadmin_protected');
          const after = await tx.user.update({
            where: { id },
            data: { status, statusReason },
            select: userSelect,
          });
          if (status !== 'active')
            await tx.refreshToken.updateMany({
              where: { userId: id, revokedAt: null },
              data: { revokedAt: new Date() },
            });
          if (status === 'banned')
            await tx.hazardReport.updateMany({
              where: { reporterId: id, expiresAt: { gt: new Date() } },
              data: { moderation: 'rejected' },
            });
          // no phone number in the audit log
          const trail = (u: typeof before) => ({ status: u.status, statusReason: u.statusReason });
          return {
            result: toUser(after),
            entityId: id,
            before: trail(before),
            after: trail(after),
          };
        }),
    );

    app.get(
      '/admin/audit',
      {
        preHandler: requirePermission('audit:read'),
        schema: {
          tags: ['admin'],
          querystring: z.object({
            entityId: z.string().max(80).optional(),
            actorId: z.string().uuid().optional(),
            /** "route" finds route.create, route.update, … */
            area: z
              .string()
              .regex(/^[A-Za-z]+$/)
              .max(40)
              .optional(),
            page,
          }),
          response: { 200: pageSchema(auditEntrySchema) },
        },
      },
      async ({ query: q }) => {
        const where: Prisma.AuditLogWhereInput = {
          ...(q.entityId && { entityId: q.entityId }),
          ...(q.actorId && { actorId: q.actorId }),
          ...(q.area && { action: { startsWith: `${q.area}.` } }),
        };
        const [rows, total] = await Promise.all([
          prisma.auditLog.findMany({
            where,
            include: { actor: { select: { displayName: true } } },
            orderBy: { id: 'desc' },
            skip: (q.page - 1) * PAGE,
            take: PAGE,
          }),
          prisma.auditLog.count({ where }),
        ]);
        return {
          items: rows.map((r) => ({
            id: String(r.id),
            at: r.at.toISOString(),
            action: r.action,
            entityType: r.entityType,
            entityId: r.entityId,
            actorId: r.actorId,
            actorName: r.actor?.displayName ?? null,
            before: r.before,
            after: r.after,
          })),
          total,
          page: q.page,
          pageSize: PAGE,
        };
      },
    );

    app.get(
      '/admin/analytics',
      {
        schema: {
          tags: ['admin'],
          querystring: z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }),
          response: { 200: analyticsSchema },
        },
      },
      async (req) => analytics(deps, req.query.days),
    );
  };
