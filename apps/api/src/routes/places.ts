import { placeCategorySchema, placeListQuerySchema, placeSchema } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { notFound } from '../lib/errors';
import { idsInBbox, publicPlaces } from '../places/repo';

/** Public, read-only. Riders see approved photos only and never the internal tested note. */
export const placeRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma, providers } = deps;

    app.get(
      '/place-categories',
      { schema: { tags: ['places'], response: { 200: z.array(placeCategorySchema) } } },
      async () => prisma.placeCategory.findMany({ orderBy: [{ order: 'asc' }, { key: 'asc' }] }),
    );

    app.get(
      '/places',
      {
        schema: {
          tags: ['places'],
          querystring: placeListQuerySchema,
          response: { 200: z.array(placeSchema) },
        },
      },
      async (req) => {
        const cats = req.query.category ? req.query.category.split(',').filter(Boolean) : null;
        const ids = await idsInBbox(
          prisma,
          req.query.bbox as [number, number, number, number],
          cats,
          req.query.limit,
        );
        return publicPlaces(prisma, ids);
      },
    );

    app.get(
      '/places/:id',
      {
        schema: {
          tags: ['places'],
          params: z.object({ id: z.string().uuid() }),
          response: { 200: placeSchema },
        },
      },
      async (req) => {
        const [p] = await publicPlaces(prisma, [req.params.id]);
        if (!p) throw notFound();
        return p;
      },
    );

    /** Approved photo files only. Keys are per-photo UUID paths, so responses are immutable. */
    app.get(
      '/media/photos/:id/:size',
      {
        schema: {
          tags: ['places'],
          params: z.object({ id: z.string().uuid(), size: z.enum(['thumb', 'medium']) }),
        },
      },
      async (req, reply) => {
        const photo = await prisma.placePhoto.findUnique({ where: { id: req.params.id } });
        const key = req.params.size === 'thumb' ? photo?.thumbKey : photo?.mediumKey;
        if (!photo || photo.moderation !== 'approved' || !key) throw notFound();
        const body = await providers.storage.getStream(key);
        if (!body) throw notFound();
        return reply
          .type('image/webp')
          .header('cache-control', 'public, max-age=31536000, immutable')
          .send(body);
      },
    );
  };
