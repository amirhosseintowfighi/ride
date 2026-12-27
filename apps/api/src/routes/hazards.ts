import multipart from '@fastify/multipart';
import {
  HAZARD_VOICE_MAX_BYTES,
  HAZARD_VOTE_RADIUS_M,
  hazardSchema,
  hazardVoteBodySchema,
  placeListQuerySchema,
  reportHazardBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import {
  castVote,
  hazardAudioKey,
  hazardFor,
  hazardsIn,
  insertHazard,
  lockHazard,
  sameHazard,
} from '../hazards/repo';
import { AppError, conflict, forbidden, notFound, rateLimited } from '../lib/errors';

const idParams = z.object({ id: z.string().uuid() });
const REPORTS_PER_DAY = 30;
const VOTES_PER_DAY = 200;

/** Hazards show at once, before a moderator (D-008); a voice note waits. */
export const hazardRoutes =
  ({ prisma, limiter, config, providers: { storage } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    await app.register(multipart, {
      limits: { fileSize: HAZARD_VOICE_MAX_BYTES, files: 1, fields: 0 },
    });
    const rider = { preHandler: app.authenticate };
    const count = async (what: string, userId: string, perDay: number) => {
      const hit = await limiter.hit(`hazard:${what}:${userId}`, perDay, 86_400);
      if (!hit.allowed) throw rateLimited(hit.retryAfterS);
    };
    const vote = async (
      id: string,
      userId: string,
      b: { vote: 1 | -1; lat: number; lon: number },
    ) =>
      prisma.$transaction(async (tx) => {
        const h = await lockHazard(tx, id, b);
        if (!h) throw notFound();
        if (h.reporterId === userId) throw forbidden('own_hazard');
        if (!h.live) throw conflict('hazard_gone');
        if (h.awayM > HAZARD_VOTE_RADIUS_M) throw forbidden('too_far');
        await castVote(tx, { ...h, id }, userId, b.vote);
      });

    app.get(
      '/hazards',
      {
        ...rider,
        schema: {
          tags: ['hazards'],
          querystring: placeListQuerySchema.pick({ bbox: true }),
          response: { 200: z.array(hazardSchema) },
        },
      },
      async (req) => hazardsIn(prisma, req.query.bbox, req.auth!.userId),
    );

    app.post(
      '/hazards',
      {
        ...rider,
        schema: {
          tags: ['hazards'],
          summary: 'Report a hazard; may answer with one that is already there, now confirmed',
          body: reportHazardBodySchema,
          response: { 200: hazardSchema, 201: hazardSchema },
        },
      },
      async (req, reply) => {
        const { reportedAt, ...b } = req.body;
        const userId = req.auth!.userId;
        if (b.type === 'checkpoint' && !config.HAZARD_CHECKPOINT_ENABLED)
          throw new AppError(400, 'hazard_type_disabled');
        const known = await prisma.hazardReport.findUnique({ where: { id: b.id } });
        if (known) {
          // the phone sends again when the first answer got lost
          if (known.reporterId !== userId) throw conflict('already_exists');
          return reply.code(200).send((await hazardFor(prisma, b.id, userId))!);
        }
        await count('report', userId, REPORTS_PER_DAY);
        const createdAt = new Date(Math.min(Date.parse(reportedAt), Date.now()));
        const same = await sameHazard(prisma, b.type, b);
        if (same) {
          if (same.reporterId !== userId) await vote(same.id, userId, { ...b, vote: 1 });
          return reply.code(200).send((await hazardFor(prisma, same.id, userId))!);
        }
        await prisma.$transaction((tx) =>
          insertHazard(tx, { ...b, reporterId: userId, createdAt }),
        );
        return reply.code(201).send((await hazardFor(prisma, b.id, userId))!);
      },
    );

    app.put(
      '/hazards/:id/vote',
      {
        ...rider,
        schema: {
          tags: ['hazards'],
          summary: 'Still there (1) or gone (-1), from someone nearby',
          params: idParams,
          body: hazardVoteBodySchema,
          response: { 200: hazardSchema },
        },
      },
      async (req) => {
        const userId = req.auth!.userId;
        await count('vote', userId, VOTES_PER_DAY);
        await vote(req.params.id, userId, req.body);
        return (await hazardFor(prisma, req.params.id, userId))!;
      },
    );

    app.put(
      '/hazards/:id/audio',
      {
        ...rider,
        schema: {
          tags: ['hazards'],
          params: idParams,
          consumes: ['multipart/form-data'],
          response: { 200: hazardSchema },
        },
      },
      async (req) => {
        const { id } = req.params;
        const reporterId = req.auth!.userId;
        const mine = { id, reporterId, moderation: { not: 'rejected' as const } };
        if (!(await prisma.hazardReport.count({ where: mine }))) throw notFound();
        const body = await req
          .file()
          .then((f) => f?.toBuffer())
          .catch((e: { code?: string }) => {
            throw e.code === 'FST_REQ_FILE_TOO_LARGE'
              ? new AppError(413, 'audio_too_large')
              : new AppError(400, 'invalid_multipart');
          });
        if (!body) throw new AppError(400, 'file_required');
        // an MP4 file starts with its size and «ftyp»
        if (body.subarray(4, 8).toString('latin1') !== 'ftyp')
          throw new AppError(415, 'unsupported_audio');
        await storage.put(hazardAudioKey(id), body, 'audio/mp4');
        const kept = await prisma.hazardReport.updateMany({
          where: mine,
          data: { audioKey: hazardAudioKey(id), moderation: 'pending' },
        });
        // the report, or the whole account, may have been deleted meanwhile
        if (!kept.count) {
          if (!(await prisma.hazardReport.count({ where: { id } })))
            await storage.delete(hazardAudioKey(id));
          throw notFound();
        }
        return (await hazardFor(prisma, id, reporterId))!;
      },
    );

    app.delete(
      '/hazards/:id',
      {
        ...rider,
        schema: { tags: ['hazards'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        const { id } = req.params;
        const gone = await prisma.hazardReport.deleteMany({
          // a refused one stays, as a trace of what was refused
          where: { id, reporterId: req.auth!.userId, moderation: { not: 'rejected' } },
        });
        if (!gone.count) throw notFound();
        await storage
          .delete(hazardAudioKey(id))
          .catch((e: unknown) => app.log.warn({ id, err: e }, 'storage delete failed'));
        return reply.code(204).send(null);
      },
    );

    app.get(
      '/media/hazards/:id',
      { schema: { tags: ['hazards'], params: idParams } },
      async (req, reply) => {
        const { id } = req.params;
        const h = await prisma.hazardReport.findFirst({
          where: { id, moderation: 'approved', audioKey: { not: null } },
        });
        const body = h?.audioKey ? await storage.getStream(h.audioKey) : null;
        if (!body) throw notFound();
        return reply.type('audio/mp4').header('cache-control', 'private, max-age=600').send(body);
      },
    );
  };
