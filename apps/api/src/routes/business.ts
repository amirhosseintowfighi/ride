import multipart from '@fastify/multipart';
import {
  businessBodySchema,
  businessReviewsSchema,
  claimBodySchema,
  claimPhotoPurposeSchema,
  MAX_CLAIM_PHOTOS,
  myBusinessSchema,
  replyBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { DELETE_FILES_JOB } from '../account/delete';
import { businessAccess } from '../business/access';
import { businessReviews, claimsOf, holderOf } from '../business/repo';
import type { AppDeps } from '../deps';
import type { Prisma } from '../generated/prisma/client';
import { enqueue } from '../jobs/queue';
import { conflict, forbidden, notFound } from '../lib/errors';
import { limitsOf } from '../lib/limits';
import { newPhotoId, PHOTO_LIMITS, readPhoto } from '../places/photos';

const idParams = z.object({ id: z.string().uuid() });
const reviewParams = z.object({ id: z.string().uuid(), reviewId: z.string().uuid() });
const none = { 204: z.null() };

/** The owner's side of a business. Whatever is public because of it waits for staff first. */
export const businessRoutes =
  ({ prisma, limiter, providers: { storage } }: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { mine, active, ownPlace, limitChanges } = businessAccess(prisma, limiter);
    await app.register(multipart, PHOTO_LIMITS);
    app.addHook('preHandler', app.authenticate);
    app.addHook('preHandler', limitChanges);

    /** locks a pending claim of this business against a decision at the same moment */
    const openClaim = async (tx: Prisma.TransactionClient, businessId: string, id: string) => {
      await tx.$queryRaw`SELECT 1 FROM "PlaceClaim" WHERE id = ${id}::uuid FOR UPDATE`;
      const c = await tx.placeClaim.findFirst({
        where: { id, businessId },
        include: { photos: true },
      });
      if (!c) throw notFound();
      if (c.status !== 'pending') throw conflict('claim_decided');
      return c;
    };

    app.get(
      '/business',
      { schema: { tags: ['business'], response: { 200: myBusinessSchema } } },
      async (req) => {
        const b = await mine(req);
        if (!b) return { business: null };
        const [places, claims] = await Promise.all([
          prisma.place.findMany({
            where: { businessId: b.id },
            select: { id: true, name: true, category: { select: { nameFa: true } } },
            orderBy: { name: 'asc' },
          }),
          claimsOf(prisma, b.id),
        ]);
        return {
          business: {
            ...b,
            places: places.map(({ category, ...p }) => ({ ...p, categoryFa: category.nameFa })),
            claims,
          },
        };
      },
    );

    app.put(
      '/business',
      {
        schema: {
          tags: ['business'],
          summary: 'Open a business account, or correct one that staff have not approved',
          body: businessBodySchema,
          response: none,
        },
      },
      async (req, reply) => {
        const b = await mine(req);
        if (!b) {
          await prisma.businessAccount.create({
            data: { ...req.body, members: { create: { userId: req.auth!.userId } } },
          });
          return reply.code(204).send(null);
        }
        if (b.status === 'suspended') throw forbidden('business_suspended');
        // in the condition, so that an approval at the same moment is not undone
        const { count } = await prisma.businessAccount.updateMany({
          where: { id: b.id, status: { in: ['pending', 'rejected'] } },
          data: { ...req.body, status: 'pending', statusReason: null },
        });
        if (!count) throw conflict('business_approved');
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/business/claims',
      {
        schema: {
          tags: ['business'],
          body: claimBodySchema,
          response: { 201: z.object({ id: z.string() }) },
        },
      },
      async (req, reply) => {
        const b = await active(req);
        const { kind, evidence } = req.body;
        const placeId = req.body.kind === 'new' ? null : req.body.placeId;
        const fields = req.body.kind === 'existing' ? undefined : req.body.fields;
        if (placeId && !(await prisma.place.count({ where: { id: placeId } }))) throw notFound();
        if (kind === 'edit') await ownPlace(b.id, placeId!);
        if (fields && !(await prisma.placeCategory.count({ where: { key: fields.categoryKey } })))
          throw notFound('category_not_found');
        const open = await prisma.placeClaim.count({
          where: { businessId: b.id, status: 'pending' },
        });
        if (open >= (await limitsOf(prisma)).maxOpenClaims) throw conflict('too_many_claims');
        let dispute = false;
        if (req.body.kind === 'existing') {
          const asked = { placeId, status: 'pending' as const, kind: 'existing' as const };
          if (await prisma.placeClaim.count({ where: { ...asked, businessId: b.id } }))
            throw conflict('already_exists');
          dispute =
            !!(await holderOf(prisma, placeId!, b.id)) ||
            (await prisma.placeClaim.count({ where: { ...asked, dispute: false } })) > 0;
          if (dispute && !req.body.dispute) throw conflict('place_disputed');
        }
        const proof = req.body.kind === 'edit' ? null : req.body.proof;
        const { id } = await prisma.placeClaim.create({
          data: {
            businessId: b.id,
            kind,
            placeId,
            fields,
            proof: proof?.kind,
            proofPhone: proof?.kind === 'phone' ? proof.number : null,
            dispute,
            evidence,
          },
          select: { id: true },
        });
        return reply.code(201).send({ id });
      },
    );

    app.delete(
      '/business/claims/:id',
      { schema: { tags: ['business'], params: idParams, response: none } },
      async (req, reply) => {
        const b = await active(req);
        await prisma.$transaction(async (tx) => {
          const c = await openClaim(tx, b.id, req.params.id);
          if (c.photos.length)
            await enqueue(tx, DELETE_FILES_JOB, { keys: c.photos.map((p) => p.storageKey) });
          await tx.placeClaim.delete({ where: { id: c.id } });
        });
        return reply.code(204).send(null);
      },
    );

    app.post(
      '/business/claims/:id/photos',
      {
        schema: {
          tags: ['business'],
          params: idParams,
          querystring: z.object({ purpose: claimPhotoPurposeSchema }),
          consumes: ['multipart/form-data'],
          response: { 201: z.object({ id: z.string() }) },
        },
      },
      async (req, reply) => {
        const b = await active(req);
        const claimId = req.params.id;
        await prisma.$transaction((tx) => openClaim(tx, b.id, claimId)); // before reading 10 MB
        const { jpeg, width, height } = await readPhoto(req);
        const id = newPhotoId();
        const storageKey = `claims/${claimId}/${id}.jpg`;
        await storage.put(storageKey, jpeg, 'image/jpeg');
        try {
          await prisma.$transaction(async (tx) => {
            const c = await openClaim(tx, b.id, claimId);
            if (c.photos.length >= MAX_CLAIM_PHOTOS) throw conflict('too_many_photos');
            await tx.placeClaimPhoto.create({
              data: {
                id,
                claimId,
                purpose: req.query.purpose,
                storageKey,
                width,
                height,
                bytes: jpeg.length,
              },
            });
            await tx.placeClaim.update({ where: { id: claimId }, data: { updatedAt: new Date() } });
          });
        } catch (e) {
          await storage.delete(storageKey); // no row, no file
          throw e;
        }
        return reply.code(201).send({ id });
      },
    );

    // ── reviews: to read and to answer, nothing else ──
    app.get(
      '/business/places/:id/reviews',
      {
        schema: { tags: ['business'], params: idParams, response: { 200: businessReviewsSchema } },
      },
      async (req) => {
        await ownPlace((await active(req, true)).id, req.params.id);
        return businessReviews(prisma, req.params.id);
      },
    );

    app.put(
      '/business/places/:id/reviews/:reviewId/reply',
      {
        schema: {
          tags: ['business'],
          summary: 'The one answer to a review; every change waits for a moderator again',
          params: reviewParams,
          body: replyBodySchema,
          response: none,
        },
      },
      async (req, reply) => {
        const b = await active(req, true);
        const { id: placeId, reviewId } = req.params;
        await ownPlace(b.id, placeId);
        const review = await prisma.placeReview.count({
          where: { id: reviewId, placeId, moderation: 'approved' },
        });
        if (!review) throw notFound();
        const data = {
          businessId: b.id,
          text: req.body.text,
          moderation: 'pending' as const,
          rejectReason: null,
        };
        await prisma.reviewReply.upsert({
          where: { reviewId },
          create: { reviewId, ...data },
          update: data,
        });
        return reply.code(204).send(null);
      },
    );

    app.delete(
      '/business/places/:id/reviews/:reviewId/reply',
      { schema: { tags: ['business'], params: reviewParams, response: none } },
      async (req, reply) => {
        const b = await active(req, true);
        await ownPlace(b.id, req.params.id);
        await prisma.reviewReply.deleteMany({
          where: { reviewId: req.params.reviewId, businessId: b.id },
        });
        return reply.code(204).send(null);
      },
    );
  };
