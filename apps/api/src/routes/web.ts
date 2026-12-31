import {
  curatedRouteSchema,
  formatDecimalFa,
  formatNumberFa,
  mapPlacesQuerySchema,
  mapPlacesSchema,
  overviewSchema,
  searchAnswerSchema,
  searchQuerySchema,
  sitemapSchema,
} from '@ride/shared';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { fullRoute } from '../curated/repo';
import type { AppDeps } from '../deps';
import { notFound, rateLimited } from '../lib/errors';
import { ogImage } from '../web/og';
import { overviewFileKey, readOverview } from '../web/overview';
import { mapPlaces, searchWeb, sitemapEntries } from '../web/repo';
import { sendFile } from './packs';

const PER_MIN = { search: 60, map: 240, og: 60 };
const slugParams = z.object({ slug: z.string().max(80) });

/** What the public web panel needs beyond the calls it shares with the phone (D-058). */
export const webRoutes =
  ({ prisma, limiter, providers: { storage } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const limit = (what: keyof typeof PER_MIN) => async (req: FastifyRequest) => {
      const hit = await limiter.hit(`web:${what}:${req.visitorIp}`, PER_MIN[what], 60);
      if (!hit.allowed) throw rateLimited(hit.retryAfterS);
    };

    app.get(
      '/search',
      {
        preHandler: limit('search'),
        schema: {
          tags: ['web'],
          summary: 'Places, towns and curated routes by name; no address search',
          querystring: searchQuerySchema,
          response: { 200: searchAnswerSchema },
        },
      },
      async (req) => searchWeb(prisma, req.query.q),
    );

    app.get(
      '/map/places',
      {
        preHandler: limit('map'),
        schema: {
          tags: ['web'],
          querystring: mapPlacesQuerySchema,
          response: { 200: mapPlacesSchema },
        },
      },
      async (req) => mapPlaces(prisma, req.query.bbox, req.query.category),
    );

    app.get(
      '/routes/by-slug/:slug',
      { schema: { tags: ['web'], params: slugParams, response: { 200: curatedRouteSchema } } },
      async (req) => {
        const found = await prisma.route.findUnique({
          where: { slug: req.params.slug },
          select: { id: true },
        });
        const r = found && (await fullRoute(prisma, found.id, { status: 'published' }));
        if (!r) throw notFound();
        return r;
      },
    );

    app.get('/sitemap', { schema: { tags: ['web'], response: { 200: sitemapSchema } } }, async () =>
      sitemapEntries(prisma),
    );

    app.get(
      '/basemap',
      { schema: { tags: ['web'], response: { 200: overviewSchema } } },
      async () => {
        const o = await readOverview(storage);
        return { map: o && { url: `/basemap/${o.version}.pmtiles`, maxZoom: o.maxZoom } };
      },
    );
    app.get(
      '/basemap/:file',
      { schema: { tags: ['web'], params: z.object({ file: z.string().max(80) }) } },
      async (req, reply) => {
        const o = await readOverview(storage);
        if (!o || req.params.file !== `${o.version}.pmtiles`) throw notFound();
        return sendFile(req, reply, storage, {
          key: overviewFileKey(o.version),
          bytes: o.bytes,
          etag: o.version,
          type: 'application/vnd.pmtiles',
        });
      },
    );

    const png = { preHandler: limit('og'), schema: { tags: ['web'] } };
    app.get(
      '/og/places/:id',
      { ...png, schema: { ...png.schema, params: z.object({ id: z.uuid() }) } },
      async (req, reply) => {
        const p = await prisma.place.findUnique({
          where: { id: req.params.id },
          include: { category: true },
        });
        if (!p) throw notFound();
        const facts = [p.category.nameFa, p.address].filter(Boolean).join('، ');
        return reply
          .type('image/png')
          .header('cache-control', 'public, max-age=86400')
          .send(await ogImage({ title: p.name, facts, icon: p.category.icon }));
      },
    );
    app.get(
      '/og/routes/:slug',
      { ...png, schema: { ...png.schema, params: slugParams } },
      async (req, reply) => {
        const found = await prisma.route.findFirst({
          where: { slug: req.params.slug, status: 'published' },
          select: { id: true },
        });
        const r = found && (await fullRoute(prisma, found.id, { status: 'published' }));
        if (!r) throw notFound();
        const difficulty = r.difficultyOverride ?? r.difficultyAuto;
        const facts = [
          r.distanceM !== null && `${formatNumberFa(Math.round(r.distanceM / 1000))} کیلومتر`,
          difficulty !== null && `سختی ${formatDecimalFa(difficulty)} از ${formatNumberFa(10)}`,
        ];
        return reply
          .type('image/png')
          .header('cache-control', 'public, max-age=86400')
          .send(
            await ogImage({
              title: r.title,
              facts: facts.filter(Boolean).join('، '),
              line: r.line as [number, number][],
            }),
          );
      },
    );
  };
