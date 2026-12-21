import multipart from '@fastify/multipart';
import {
  adminPlaceListQuerySchema,
  adminPlacePhotoSchema,
  adminPlaceSchema,
  createPlaceBodySchema,
  moderatePhotoBodySchema,
  pageSchema,
  placeCategorySchema,
  premiumNeedsNote,
  updatePlaceBodySchema,
  updatePlaceCategoryBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../../deps';
import type { Prisma } from '../../generated/prisma/client';
import { enqueue } from '../../jobs/queue';
import { AppError, conflict, notFound } from '../../lib/errors';
import {
  normaliseUpload,
  newPhotoId,
  PHOTO_MAX_BYTES,
  PHOTO_THUMBNAILS_JOB,
  photoKeys,
} from '../../places/photos';
import {
  adminPhoto,
  adminPlace,
  adminPlaces,
  createFields,
  setFuelTypes,
  updateFields,
  setPoint,
} from '../../places/repo';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';

const idParams = z.object({ id: z.string().uuid() });
const keyParams = z.object({ key: placeCategorySchema.shape.key });

export const adminPlaceRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma, providers } = deps;
    const storage = providers.storage;
    const canWrite = requirePermission('places:write');
    const canModerate = requirePermission('content:moderate');

    await app.register(multipart, {
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1, fields: 2, fieldSize: 1000 },
    });

    // ── categories ──
    app.get(
      '/admin/place-categories',
      {
        schema: {
          tags: ['admin'],
          response: { 200: z.array(placeCategorySchema.extend({ placeCount: z.number().int() })) },
        },
      },
      async () => {
        const cats = await prisma.placeCategory.findMany({
          orderBy: [{ order: 'asc' }, { key: 'asc' }],
          include: { _count: { select: { places: true } } },
        });
        return cats.map(({ _count, ...c }) => ({ ...c, placeCount: _count.places }));
      },
    );

    app.post(
      '/admin/place-categories',
      {
        preHandler: canWrite,
        config: { audit: { action: 'placeCategory.create', entityType: 'PlaceCategory' } },
        schema: {
          tags: ['admin'],
          body: placeCategorySchema,
          response: { 201: placeCategorySchema },
        },
      },
      async (req, reply) => {
        const c = await audited(req, prisma, async (tx) => {
          const c = await tx.placeCategory.create({ data: req.body });
          return { result: c, entityId: c.key, after: c };
        });
        return reply.code(201).send(c);
      },
    );

    app.patch(
      '/admin/place-categories/:key',
      {
        preHandler: canWrite,
        config: { audit: { action: 'placeCategory.update', entityType: 'PlaceCategory' } },
        schema: {
          tags: ['admin'],
          params: keyParams,
          body: updatePlaceCategoryBodySchema,
          response: { 200: placeCategorySchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const before = await tx.placeCategory.findUnique({ where: { key: req.params.key } });
          if (!before) throw notFound();
          const after = await tx.placeCategory.update({
            where: { key: before.key },
            data: req.body,
          });
          return { result: after, entityId: after.key, before, after };
        }),
    );

    app.delete(
      '/admin/place-categories/:key',
      {
        preHandler: canWrite,
        config: { audit: { action: 'placeCategory.delete', entityType: 'PlaceCategory' } },
        schema: { tags: ['admin'], params: keyParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const before = await tx.placeCategory.findUnique({
            where: { key: req.params.key },
            include: { _count: { select: { places: true } } },
          });
          if (!before) throw notFound();
          if (before._count.places > 0) throw conflict('category_in_use');
          await tx.placeCategory.delete({ where: { key: before.key } });
          const { _count, ...row } = before;
          return { result: null, entityId: row.key, before: row };
        });
        return reply.code(204).send(null);
      },
    );

    // ── places ──
    app.get(
      '/admin/places',
      {
        schema: {
          tags: ['admin'],
          querystring: adminPlaceListQuerySchema,
          response: { 200: pageSchema(adminPlaceSchema) },
        },
      },
      async (req) => {
        const { q, category, page, pageSize } = req.query;
        const where: Prisma.PlaceWhereInput = {
          ...(category ? { categoryKey: category } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: 'insensitive' } },
                  { nameEn: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        };
        const [total, rows] = await Promise.all([
          prisma.place.count({ where }),
          prisma.place.findMany({
            where,
            select: { id: true },
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
        ]);
        return {
          items: await adminPlaces(
            prisma,
            rows.map((r) => r.id),
          ),
          total,
          page,
          pageSize,
        };
      },
    );

    app.get(
      '/admin/places/:id',
      { schema: { tags: ['admin'], params: idParams, response: { 200: adminPlaceSchema } } },
      async (req) => (await adminPlace(prisma, req.params.id)) ?? Promise.reject(notFound()),
    );

    app.post(
      '/admin/places',
      {
        preHandler: canWrite,
        config: { audit: { action: 'place.create', entityType: 'Place' } },
        schema: {
          tags: ['admin'],
          body: createPlaceBodySchema,
          response: { 201: adminPlaceSchema },
        },
      },
      async (req, reply) => {
        const created = await audited(req, prisma, async (tx) => {
          const row = await tx.place.create({
            data: {
              ...createFields(req.body),
              source: 'admin',
              verifiedAt: req.body.verified ? new Date() : null,
            },
          });
          await setPoint(tx, row.id, req.body.lat, req.body.lon);
          await setFuelTypes(tx, row.id, row.categoryKey, req.body.fuelTypes);
          const after = (await adminPlace(tx, row.id))!;
          return { result: after, entityId: row.id, after };
        });
        return reply.code(201).send(created);
      },
    );

    app.patch(
      '/admin/places/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'place.update', entityType: 'Place' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: updatePlaceBodySchema,
          response: { 200: adminPlaceSchema },
        },
      },
      async (req) =>
        audited(req, prisma, async (tx) => {
          const before = await adminPlace(tx, req.params.id);
          if (!before) throw notFound();
          const b = req.body;
          const merged = {
            premium: b.premium ?? before.premium,
            testedNote: b.testedNote === undefined ? before.testedNote : b.testedNote,
          };
          if (!premiumNeedsNote(merged)) throw new AppError(400, 'premium_requires_tested_note');
          if ((b.lat === undefined) !== (b.lon === undefined))
            throw new AppError(400, 'lat_lon_together');
          const becameVerified = b.verified === true && !before.verified;
          const row = await tx.place.update({
            where: { id: before.id },
            data: {
              ...updateFields(b),
              // an edited OSM row becomes ours: the next OSM import won't overwrite it (osmId stays for attribution)
              ...(before.source === 'osm' ? { source: 'admin' as const } : {}),
              ...(becameVerified ? { verifiedAt: new Date() } : {}),
              ...(b.verified === false ? { verifiedAt: null } : {}),
            },
          });
          if (b.lat !== undefined && b.lon !== undefined) await setPoint(tx, row.id, b.lat, b.lon);
          await setFuelTypes(tx, row.id, row.categoryKey, b.fuelTypes);
          const after = (await adminPlace(tx, row.id))!;
          return { result: after, entityId: row.id, before, after };
        }),
    );

    app.delete(
      '/admin/places/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'place.delete', entityType: 'Place' } },
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        const removed = await audited(req, prisma, async (tx) => {
          const before = await adminPlace(tx, req.params.id);
          if (!before) throw notFound();
          const photos = await tx.placePhoto.findMany({ where: { placeId: before.id } });
          await tx.place.delete({ where: { id: before.id } }); // photos/fuel row cascade
          return { result: photos, entityId: before.id, before };
        });
        await deleteFiles(removed.flatMap((p) => [p.storageKey, p.thumbKey, p.mediumKey]));
        return reply.code(204).send(null);
      },
    );

    // ── photos ──
    app.post(
      '/admin/places/:id/photos',
      {
        preHandler: canWrite,
        config: { audit: { action: 'placePhoto.upload', entityType: 'PlacePhoto' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          consumes: ['multipart/form-data'],
          response: { 201: adminPlacePhotoSchema },
        },
      },
      async (req, reply) => {
        const place = await prisma.place.findUnique({ where: { id: req.params.id } });
        if (!place) throw notFound();
        let file: Buffer | null = null;
        let caption: string | null = null;
        try {
          for await (const part of req.parts()) {
            if (part.type === 'file' && part.fieldname === 'file') file = await part.toBuffer();
            else if (part.type === 'field' && part.fieldname === 'caption')
              caption = String(part.value).trim().slice(0, 200) || null;
          }
        } catch (e) {
          if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE')
            throw new AppError(413, 'photo_too_large');
          throw new AppError(400, 'invalid_multipart');
        }
        if (!file) throw new AppError(400, 'file_required');
        const img = await normaliseUpload(file);
        const id = newPhotoId();
        const keys = photoKeys(place.id, id);
        await storage.put(keys.original, img.jpeg, 'image/jpeg');
        try {
          const created = await audited(req, prisma, async (tx) => {
            const p = await tx.placePhoto.create({
              data: {
                id,
                placeId: place.id,
                storageKey: keys.original,
                width: img.width,
                height: img.height,
                bytes: img.jpeg.length,
                caption,
                uploadedBy: req.auth!.userId,
              },
            });
            await enqueue(tx, PHOTO_THUMBNAILS_JOB, { photoId: p.id });
            return { result: p, entityId: p.id, after: p };
          });
          return reply.code(201).send(adminPhoto(created));
        } catch (e) {
          await deleteFiles([keys.original]); // no row → no orphan file
          throw e;
        }
      },
    );

    app.get(
      '/admin/photos',
      {
        schema: {
          tags: ['admin'],
          querystring: z.object({
            moderation: z.enum(['pending', 'approved', 'rejected']).default('pending'),
            page: z.coerce.number().int().min(1).default(1),
          }),
          response: {
            200: pageSchema(
              adminPlacePhotoSchema.extend({ placeId: z.string().uuid(), placeName: z.string() }),
            ),
          },
        },
      },
      async (req) => {
        const pageSize = 30;
        const where = { moderation: req.query.moderation };
        const [total, rows] = await Promise.all([
          prisma.placePhoto.count({ where }),
          prisma.placePhoto.findMany({
            where,
            include: { place: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
            skip: (req.query.page - 1) * pageSize,
            take: pageSize,
          }),
        ]);
        return {
          items: rows.map((r) => ({
            ...adminPhoto(r),
            placeId: r.placeId,
            placeName: r.place.name,
          })),
          total,
          page: req.query.page,
          pageSize,
        };
      },
    );

    app.post(
      '/admin/photos/:id/moderation',
      {
        preHandler: canModerate,
        config: { audit: { action: 'placePhoto.moderate', entityType: 'PlacePhoto' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: moderatePhotoBodySchema,
          response: { 200: adminPlacePhotoSchema },
        },
      },
      async (req) =>
        adminPhoto(
          await audited(req, prisma, async (tx) => {
            const before = await tx.placePhoto.findUnique({ where: { id: req.params.id } });
            if (!before) throw notFound();
            const after = await tx.placePhoto.update({
              where: { id: before.id },
              data: {
                moderation: req.body.decision,
                rejectReason: req.body.decision === 'rejected' ? req.body.reason : null,
                moderatedBy: req.auth!.userId,
                moderatedAt: new Date(),
              },
            });
            return { result: after, entityId: after.id, before, after };
          }),
        ),
    );

    app.delete(
      '/admin/photos/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'placePhoto.delete', entityType: 'PlacePhoto' } },
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        const before = await audited(req, prisma, async (tx) => {
          const before = await tx.placePhoto.findUnique({ where: { id: req.params.id } });
          if (!before) throw notFound();
          await tx.placePhoto.delete({ where: { id: before.id } });
          return { result: before, entityId: before.id, before };
        });
        await deleteFiles([before.storageKey, before.thumbKey, before.mediumKey]);
        return reply.code(204).send(null);
      },
    );

    /** Staff can view any photo, including pending/rejected ones. */
    app.get(
      '/admin/photos/:id/file/:size',
      {
        schema: {
          tags: ['admin'],
          params: z.object({
            id: z.string().uuid(),
            size: z.enum(['original', 'thumb', 'medium']),
          }),
        },
      },
      async (req, reply) => {
        const p = await prisma.placePhoto.findUnique({ where: { id: req.params.id } });
        const key = !p
          ? null
          : req.params.size === 'original'
            ? p.storageKey
            : req.params.size === 'thumb'
              ? p.thumbKey
              : p.mediumKey;
        const body = key ? await storage.getStream(key) : null;
        if (!body) throw notFound();
        return reply
          .type(req.params.size === 'original' ? 'image/jpeg' : 'image/webp')
          .header('cache-control', 'private, no-store')
          .send(body);
      },
    );

    async function deleteFiles(keys: (string | null)[]) {
      for (const k of keys) {
        if (!k) continue;
        await storage
          .delete(k)
          .catch((e: unknown) => app.log.warn({ key: k, err: e }, 'storage delete failed'));
      }
    }
  };
