import multipart from '@fastify/multipart';
import {
  curatedRouteSchema,
  curatedRouteSummarySchema,
  myReviewSchema,
  reviewBodySchema,
  reviewKindSchema,
  reviewListSchema,
  type ReviewKind,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { fullRoute, routeSummaries } from '../curated/repo';
import type { AppDeps } from '../deps';
import { forbidden, notFound, rateLimited } from '../lib/errors';
import { newPhotoId, PHOTO_LIMITS, readPhoto, renditions } from '../places/photos';
import {
  approvedReviews,
  deleteReview,
  findReview,
  myReview,
  photoIsPublic,
  ratings,
  reviewPhotoKey,
  saveReview,
  setReviewPhoto,
} from '../reviews/repo';

const idParams = z.object({ id: z.string().uuid() });
const subjectParams = z.object({ kind: reviewKindSchema, id: z.string().uuid() });
const REVIEW_CHANGES_PER_DAY = 40;

/** What riders see: published routes and approved reviews, plus their own reviews. */
export const curatedRoutes =
  ({ prisma, limiter, providers: { storage } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(multipart, PHOTO_LIMITS);

    app.get(
      '/routes',
      { schema: { tags: ['routes'], response: { 200: z.array(curatedRouteSummarySchema) } } },
      async () => routeSummaries(prisma, { status: 'published' }),
    );

    app.get(
      '/routes/:id',
      { schema: { tags: ['routes'], params: idParams, response: { 200: curatedRouteSchema } } },
      async (req) => {
        const r = await fullRoute(prisma, req.params.id, { status: 'published' });
        if (!r) throw notFound();
        return r;
      },
    );

    app.get(
      '/media/route-photos/:id/:size',
      {
        schema: {
          tags: ['routes'],
          params: idParams.extend({ size: z.enum(['thumb', 'medium']) }),
        },
      },
      async (req, reply) => {
        const photo = await prisma.routePhoto.findFirst({
          where: { id: req.params.id, moderation: 'approved', route: { status: 'published' } },
        });
        const key = req.params.size === 'thumb' ? photo?.thumbKey : photo?.mediumKey;
        const body = key ? await storage.getStream(key) : null;
        if (!body) throw notFound();
        return reply.type('image/webp').header('cache-control', 'public, max-age=86400').send(body);
      },
    );

    app.get(
      '/media/reviews/:id',
      { schema: { tags: ['reviews'], params: idParams } },
      async (req, reply) => {
        const key = reviewPhotoKey(req.params.id);
        const body = (await photoIsPublic(prisma, key)) ? await storage.getStream(key) : null;
        if (!body) throw notFound();
        // short: a moderator can take it back
        return reply.type('image/webp').header('cache-control', 'public, max-age=3600').send(body);
      },
    );

    const subjectExists = async (kind: ReviewKind, id: string) =>
      kind === 'routes'
        ? prisma.route.count({ where: { id, status: 'published' } })
        : prisma.place.count({ where: { id } });
    const requireSubject = async (kind: ReviewKind, id: string) => {
      if (!(await subjectExists(kind, id))) throw notFound();
    };
    const countChange = async (userId: string) => {
      const hit = await limiter.hit(`review:${userId}`, REVIEW_CHANGES_PER_DAY, 86_400);
      if (!hit.allowed) throw rateLimited(hit.retryAfterS);
    };
    const drop = async (key: string | null) => {
      if (key)
        await storage
          .delete(key)
          .catch((e: unknown) => app.log.warn({ key, err: e }, 'storage delete failed'));
    };

    app.get(
      '/:kind/:id/reviews',
      { schema: { tags: ['reviews'], params: subjectParams, response: { 200: reviewListSchema } } },
      async (req) => {
        const { kind, id } = req.params;
        await requireSubject(kind, id);
        const [rated, items] = await Promise.all([
          ratings(prisma, kind, [id]),
          approvedReviews(prisma, kind, id),
        ]);
        return { rating: rated.get(id) ?? null, items };
      },
    );

    app.get(
      '/:kind/:id/review',
      {
        preHandler: app.authenticate,
        schema: {
          tags: ['reviews'],
          params: subjectParams,
          response: { 200: myReviewSchema.nullable() },
        },
      },
      async (req, reply) => {
        const { kind, id } = req.params;
        const r = await findReview(prisma, kind, { subjectId: id, userId: req.auth!.userId });
        return reply.type('application/json').send(r && myReview(r));
      },
    );

    app.put(
      '/:kind/:id/review',
      {
        preHandler: app.authenticate,
        schema: {
          tags: ['reviews'],
          summary: 'Write or change my review; it waits for a moderator each time',
          params: subjectParams,
          body: reviewBodySchema,
          response: { 200: myReviewSchema },
        },
      },
      async (req) => {
        const { kind, id: subjectId } = req.params;
        const userId = req.auth!.userId;
        await requireSubject(kind, subjectId);
        if (
          kind === 'places' &&
          (await prisma.place.count({
            where: { id: subjectId, business: { members: { some: { userId } } } },
          }))
        )
          throw forbidden('own_place');
        await countChange(userId);
        await saveReview(prisma, kind, { subjectId, userId, ...req.body });
        return myReview((await findReview(prisma, kind, { subjectId, userId }))!);
      },
    );

    app.delete(
      '/:kind/:id/review',
      {
        preHandler: app.authenticate,
        schema: { tags: ['reviews'], params: subjectParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        const { kind, id } = req.params;
        const r = await findReview(prisma, kind, { subjectId: id, userId: req.auth!.userId });
        if (r) {
          await deleteReview(prisma, kind, r.id);
          await drop(r.photoKey);
        }
        return reply.code(204).send(null);
      },
    );

    app.put(
      '/:kind/:id/review/photo',
      {
        preHandler: app.authenticate,
        schema: {
          tags: ['reviews'],
          params: subjectParams,
          consumes: ['multipart/form-data'],
          response: { 200: myReviewSchema },
        },
      },
      async (req) => {
        const { kind, id } = req.params;
        const r = await findReview(prisma, kind, { subjectId: id, userId: req.auth!.userId });
        if (!r) throw notFound('review_first');
        await countChange(req.auth!.userId);
        const { jpeg } = await readPhoto(req);
        const key = reviewPhotoKey(newPhotoId());
        await storage.put(key, (await renditions(jpeg)).medium, 'image/webp');
        // the review, or the whole account, may have been deleted meanwhile
        if (!(await setReviewPhoto(prisma, kind, r.id, key))) {
          await drop(key);
          throw notFound('review_first');
        }
        await drop(r.photoKey);
        return myReview((await findReview(prisma, kind, { id: r.id }))!);
      },
    );
  };
