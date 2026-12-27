import { geocodeAnswerSchema, geocodeQuerySchema } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppDeps } from '../deps';
import { AppError, rateLimited } from '../lib/errors';

const SEARCHES_PER_MIN = 30;

/** Online place search, for points outside the maps on the phone. */
export const geocodeRoutes =
  ({ providers, limiter }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('preHandler', app.identify);
    app.get(
      '/geocode',
      {
        schema: {
          tags: ['trips'],
          querystring: geocodeQuerySchema,
          response: { 200: geocodeAnswerSchema },
        },
      },
      async (req) => {
        const hit = await limiter.hit(
          `geocode:${req.auth?.userId ?? req.visitorIp}`,
          SEARCHES_PER_MIN,
          60,
        );
        if (!hit.allowed) throw rateLimited(hit.retryAfterS);
        const { q, lat, lon } = req.query;
        const near = lat !== undefined && lon !== undefined ? { lat, lon } : undefined;
        const found = await providers.geocoding.search({ text: q, near, limit: 10 }).catch((e) => {
          throw new AppError(502, 'search_unavailable', (e as Error).message);
        });
        return {
          provider: providers.geocoding.name,
          hits: found.map((h) => ({ name: h.name, region: h.region ?? null, ...h.location })),
        };
      },
    );
  };
