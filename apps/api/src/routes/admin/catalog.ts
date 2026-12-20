import {
  createMotorcycleModelBodySchema,
  motorcycleModelSchema,
  updateMotorcycleModelBodySchema,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../../deps';
import { AppError, conflict, notFound } from '../../lib/errors';
import { audited } from '../../plugins/audit';
import { requirePermission } from '../../plugins/auth';
import { toModelDto } from '../catalog';

const idParams = z.object({ id: z.string().uuid() });

export const adminCatalogRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma } = deps;
    const canWrite = requirePermission('catalog:write');

    app.post(
      '/admin/motorcycle-models',
      {
        preHandler: canWrite,
        config: { audit: { action: 'motorcycleModel.create', entityType: 'MotorcycleModel' } },
        schema: {
          tags: ['admin'],
          body: createMotorcycleModelBodySchema,
          response: { 201: motorcycleModelSchema },
        },
      },
      async (req, reply) => {
        const created = await audited(req, prisma, async (tx) => {
          const m = await tx.motorcycleModel.create({ data: { ...req.body, source: 'admin' } });
          return { result: m, entityId: m.id, after: m };
        });
        return reply.code(201).send(toModelDto(created));
      },
    );

    app.patch(
      '/admin/motorcycle-models/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'motorcycleModel.update', entityType: 'MotorcycleModel' } },
        schema: {
          tags: ['admin'],
          params: idParams,
          body: updateMotorcycleModelBodySchema,
          response: { 200: motorcycleModelSchema },
        },
      },
      async (req) => {
        const updated = await audited(req, prisma, async (tx) => {
          const before = await tx.motorcycleModel.findUnique({ where: { id: req.params.id } });
          if (!before) throw notFound();
          const yearFrom = req.body.yearFrom ?? before.yearFrom ?? 0;
          const yearTo = req.body.yearTo === undefined ? before.yearTo : req.body.yearTo;
          if (yearTo !== null && yearTo < yearFrom)
            throw new AppError(400, 'yearTo_before_yearFrom');
          const after = await tx.motorcycleModel.update({
            where: { id: before.id },
            data: req.body,
          });
          return { result: after, entityId: after.id, before, after };
        });
        return toModelDto(updated);
      },
    );

    app.delete(
      '/admin/motorcycle-models/:id',
      {
        preHandler: canWrite,
        config: { audit: { action: 'motorcycleModel.delete', entityType: 'MotorcycleModel' } },
        schema: { tags: ['admin'], params: idParams, response: { 204: z.null() } },
      },
      async (req, reply) => {
        await audited(req, prisma, async (tx) => {
          const before = await tx.motorcycleModel.findUnique({ where: { id: req.params.id } });
          if (!before) throw notFound();
          const inUse = await tx.userMotorcycle.count({ where: { modelId: before.id } });
          if (inUse > 0)
            throw conflict('model_in_use', `${inUse} rider bike(s) reference this model`);
          await tx.motorcycleModel.delete({ where: { id: before.id } });
          return { result: null, entityId: before.id, before };
        });
        return reply.code(204).send(null);
      },
    );
  };
