import {
  adminReviewSchema,
  adminRouteSchema,
  adminRouteSummarySchema,
  createRouteBodySchema,
  moderateReviewBodySchema,
  moderationSchema,
  pageSchema,
  reviewKindSchema,
  routeStatusSchema,
  updateRouteBodySchema,
} from '@ride/shared';
import multipart from '@fastify/multipart';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { bannedMetres, evaluateLine } from '../../curated/evaluate';
import { fullRoute, lineOf, routeSummaries, setLine } from '../../curated/repo';
import type { AppDeps } from '../../deps';
import { AppError, conflict, notFound } from '../../lib/errors';
import { newPhotoId, PHOTO_LIMITS, readPhoto, renditions } from '../../places/photos';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';
import { decideReview, findReview, reviewPhotoKey, reviewQueue } from '../../reviews/repo';
import { BANNED_MIN_M } from '../../trips/plan';

const idParams = z.object({ id: z.string().uuid() });
const PAGE = 30;

export const adminCuratedRoutes =
  ({ prisma, providers }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { storage } = providers;
    const canWrite = requirePermission('routes:write');
    const canModerate = requirePermission('content:moderate');
    await app.register(multipart, PHOTO_LIMITS);
    const drop = async (keys: (string | null)[]) => {
      for (const key of keys)
        if (key)
          await storage
            .delete(key)
            .catch((e: unknown) => app.log.warn({ key, err: e }, 'storage delete failed'));
    };
    /** thousands of points don't belong in the audit log */
    const forAudit = <T extends { line: unknown[] }>({ line, ...r }: T) => ({
      ...r,
      linePoints: line.length,
    });

    app.get(
      '/admin/routes',
      { schema: { tags: ['admin'], response: { 200: z.array(adminRouteSummarySchema) } } },
      async () => routeSummaries(prisma, {}),
    );

    app.get(
      '/admin/routes/:id',
      { schema: { tags: ['admin'], params: idParams, response: { 200: adminRouteSchema } } },
      async (req) => (await fullRoute(prisma, req.params.id)) ?? Promise.reject(notFound()),
    );

    app.post(
      '/admin/routes',
      {
        preHandler: canWrite,
        config: { audit: { action: 'route.create', entityType: 'Route' } },
        schema: {
          tags: ['admin'],
          body: createRouteBodySchema,
          response: { 201: adminRouteSchema },
        },
      },
      async (req, reply) => {
        const { line, ...data } = req.body;
        const facts = line && (await evaluateLine(line, { prisma, providers }));
        const created = await audited(req, prisma, async (tx) => {
          const { id } = await tx.route.create({
            data: { ...data, source: 'admin', createdById: req.auth!.userId },
          });
          if (line && facts) await setLine(tx, id, line, facts);
          const after = (await fullRoute(tx, id))!;
          return { result: after, entityId: id, after: forAudit(after) };
        });
        return reply.code(201).send(created);
      },
    );

    app.patch(
      '/admin/routes/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'route.update', entityType: 'Route' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: updateRouteBodySchema,
          response: { 200: adminRouteSchema },
        },
      },
      async (req) => {
        const { line, ...data } = req.body;
        // a public route must not slip onto a motorway by a later change of its line
        const current = await prisma.route.findUnique({ where: { id: req.params.id } });
        if (!current) throw notFound();
        if (line && current.status === 'published') await refuseMotorway(line);
        const facts = line && (await evaluateLine(line, { prisma, providers }));
        return audited(req, prisma, async (tx) => {
          const before = await fullRoute(tx, req.params.id);
          if (!before) throw notFound();
          await tx.route.update({
            where: { id: before.id },
            // an edited seed route is ours now: the next seed run leaves it alone
            data: { ...data, ...(before.source === 'seed' ? { source: 'admin' as const } : {}) },
          });
          if (line && facts) await setLine(tx, before.id, line, facts);
          const after = (await fullRoute(tx, before.id))!;
          return {
            result: after,
            entityId: before.id,
            before: forAudit(before),
            after: forAudit(after),
          };
        });
      },
    );

    const refuseMotorway = async (line: [number, number][]) => {
      if ((await bannedMetres(line, providers)) >= BANNED_MIN_M)
        throw new AppError(422, 'route_uses_motorway');
    };

    app.post(
      '/admin/routes/:id/status',
      {
        preHandler: canWrite,
        config: { audit: { action: 'route.status', entityType: 'Route' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: z.object({ status: routeStatusSchema }),
          response: { 200: adminRouteSchema },
        },
      },
      async (req) => {
        const { status } = req.body;
        if (status === 'published') {
          const line = await lineOf(prisma, req.params.id);
          if (line.length > 0) await refuseMotorway(line);
        }
        return audited(req, prisma, async (tx) => {
          const before = await fullRoute(tx, req.params.id);
          if (!before) throw notFound();
          if (status === 'published' && before.line.length === 0)
            throw new AppError(422, 'route_needs_line');
          await tx.route.update({
            where: { id: before.id },
            data: {
              status,
              ...(status === 'published' && !before.publishedAt ? { publishedAt: new Date() } : {}),
            },
          });
          return {
            result: (await fullRoute(tx, before.id))!,
            entityId: before.id,
            before: { status: before.status },
            after: { status },
          };
        });
      },
    );

    app.delete(
      '/admin/routes/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'route.delete', entityType: 'Route' } },
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        const keys = await audited(req, prisma, async (tx) => {
          const before = await fullRoute(tx, req.params.id);
          if (!before) throw notFound();
          // riders may have reviewed it: archive instead
          if (before.publishedAt) throw conflict('route_was_published');
          const photos = await tx.routePhoto.findMany({ where: { routeId: before.id } });
          await tx.route.delete({ where: { id: before.id } });
          return {
            result: photos.flatMap((p) => [p.storageKey, p.thumbKey, p.mediumKey]),
            entityId: before.id,
            before: forAudit(before),
          };
        });
        await drop(keys);
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/admin/routes/:id/photos',
      {
        preHandler: canWrite,
        config: { audit: { action: 'routePhoto.upload', entityType: 'RoutePhoto' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          consumes: ['multipart/form-data'],
          response: { 201: adminRouteSchema },
        },
      },
      async (req, reply) => {
        const { id: routeId } = req.params;
        if (!(await prisma.route.count({ where: { id: routeId } }))) throw notFound();
        const img = await readPhoto(req);
        const id = newPhotoId();
        const base = `routes/${routeId}/${id}`;
        const [storageKey, thumbKey, mediumKey] = ['original.jpg', 'thumb.webp', 'medium.webp'].map(
          (f) => `${base}/${f}`,
        ) as [string, string, string];
        const { thumb, medium } = await renditions(img.jpeg);
        await storage.put(storageKey, img.jpeg, 'image/jpeg');
        await storage.put(thumbKey, thumb, 'image/webp');
        await storage.put(mediumKey, medium, 'image/webp');
        try {
          const route = await audited(req, prisma, async (tx) => {
            const order = await tx.routePhoto.count({ where: { routeId } });
            const p = await tx.routePhoto.create({
              data: {
                id,
                routeId,
                storageKey,
                thumbKey,
                mediumKey,
                width: img.width,
                height: img.height,
                bytes: img.jpeg.length,
                caption: img.caption,
                order,
                uploadedBy: req.auth!.userId,
              },
            });
            return { result: (await fullRoute(tx, routeId))!, entityId: id, after: p };
          });
          return reply.code(201).send(route);
        } catch (e) {
          await drop([storageKey, thumbKey, mediumKey]);
          throw e;
        }
      },
    );

    app.delete(
      '/admin/route-photos/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'routePhoto.delete', entityType: 'RoutePhoto' } },
        schema: { tags: ['admin'], params: idParams, response: { 200: adminRouteSchema } },
      },
      async (req) => {
        const { photo, route } = await audited(req, prisma, async (tx) => {
          const photo = await tx.routePhoto.findUnique({ where: { id: req.params.id } });
          if (!photo) throw notFound();
          await tx.routePhoto.delete({ where: { id: photo.id } });
          return {
            result: { photo, route: (await fullRoute(tx, photo.routeId))! },
            entityId: photo.id,
            before: photo,
          };
        });
        await drop([photo.storageKey, photo.thumbKey, photo.mediumKey]);
        return route;
      },
    );

    /** Staff see photos of drafts, and review photos that still wait. */
    const sendPrivate = async (key: string | null | undefined) => {
      const body = key ? await storage.getStream(key) : null;
      if (!body) throw notFound();
      return body;
    };
    app.get(
      '/admin/media/route-photos/:id/:size',
      {
        schema: {
          tags: ['admin'],
          params: idParams.extend({ size: z.enum(['thumb', 'medium']) }),
        },
      },
      async (req, reply) => {
        const p = await prisma.routePhoto.findUnique({ where: { id: req.params.id } });
        const body = await sendPrivate(req.params.size === 'thumb' ? p?.thumbKey : p?.mediumKey);
        return reply.type('image/webp').header('cache-control', 'private, no-store').send(body);
      },
    );
    app.get(
      '/admin/media/reviews/:id',
      { schema: { tags: ['admin'], params: idParams } },
      async (req, reply) => {
        const body = await sendPrivate(reviewPhotoKey(req.params.id));
        return reply.type('image/webp').header('cache-control', 'private, no-store').send(body);
      },
    );

    app.get(
      '/admin/reviews',
      {
        schema: {
          tags: ['admin'],
          querystring: z.object({
            moderation: moderationSchema.default('pending'),
            page: z.coerce.number().int().min(1).default(1),
          }),
          response: { 200: pageSchema(adminReviewSchema) },
        },
      },
      async ({ query: { moderation, page } }) => ({
        ...(await reviewQueue(prisma, { moderation, skip: (page - 1) * PAGE, take: PAGE })),
        page,
        pageSize: PAGE,
      }),
    );

    app.post(
      '/admin/reviews/:kind/:id/moderation',
      {
        preHandler: canModerate,
        config: { audit: { action: 'review.moderate', entityType: 'Review' } },
        schema: {
          tags: ['admin'],
          params: idParams.extend({ kind: reviewKindSchema }),
          body: moderateReviewBodySchema,
          response: { 200: adminReviewSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const { kind, id } = req.params;
          const { decision, version } = req.body;
          const before = await findReview(tx, kind, { id }, true);
          if (!before) throw notFound();
          if (before.updatedAt.toISOString() !== version) throw conflict('review_changed');
          await decideReview(tx, kind, id, {
            decision,
            reason: req.body.decision === 'rejected' ? req.body.reason : null,
            by: req.auth!.userId,
          });
          const { items } = await reviewQueue(tx, { moderation: decision, id, take: 1 });
          return { result: items[0]!, entityId: id, before, after: items[0]! };
        }),
    );
  };
