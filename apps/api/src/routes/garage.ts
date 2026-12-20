import {
  createUserMotorcycleBodySchema,
  updateUserMotorcycleBodySchema,
  userMotorcycleSchema,
  type UserMotorcycle,
} from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import type { MotorcycleModel, UserMotorcycle as Row } from '../generated/prisma/client';
import { conflict, notFound } from '../lib/errors';

export const MAX_BIKES = 10;

function tankOverride(overrides: unknown): number | null {
  const v = (overrides as { tankL?: unknown } | null)?.tankL;
  return typeof v === 'number' ? v : null;
}

export function toGarageDto(b: Row & { model: MotorcycleModel }): UserMotorcycle {
  const override = tankOverride(b.overrides);
  return {
    id: b.id,
    modelId: b.modelId,
    model: {
      make: b.model.make,
      model: b.model.model,
      yearFrom: b.model.yearFrom ?? 0,
      tankL: b.model.tankL,
    },
    nickname: b.nickname,
    odometerKm: b.odometerKm,
    luggageKg: b.luggageKg,
    tankOverrideL: override,
    tankL: override ?? b.model.tankL,
    calibrationN: b.calibrationN,
  };
}

const idParams = z.object({ id: z.string().uuid() });

export const garageRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma } = deps;
    app.addHook('preHandler', app.authenticate);

    const findOwned = async (id: string, userId: string) => {
      const bike = await prisma.userMotorcycle.findFirst({
        where: { id, userId, archivedAt: null },
        include: { model: true },
      });
      if (!bike) throw notFound('bike_not_found');
      return bike;
    };

    app.get(
      '/me/motorcycles',
      { schema: { tags: ['garage'], response: { 200: z.array(userMotorcycleSchema) } } },
      async (req) => {
        const bikes = await prisma.userMotorcycle.findMany({
          where: { userId: req.auth!.userId, archivedAt: null },
          include: { model: true },
          orderBy: { createdAt: 'asc' },
        });
        return bikes.map(toGarageDto);
      },
    );

    app.post(
      '/me/motorcycles',
      {
        schema: {
          tags: ['garage'],
          body: createUserMotorcycleBodySchema,
          response: { 201: userMotorcycleSchema },
        },
      },
      async (req, reply) => {
        const userId = req.auth!.userId;
        const count = await prisma.userMotorcycle.count({ where: { userId, archivedAt: null } });
        if (count >= MAX_BIKES) throw conflict('garage_full');
        const model = await prisma.motorcycleModel.findUnique({ where: { id: req.body.modelId } });
        if (!model) throw notFound('model_not_found');
        const { tankOverrideL, ...rest } = req.body;
        const bike = await prisma.userMotorcycle.create({
          data: {
            ...rest,
            userId,
            overrides: tankOverrideL === null ? {} : { tankL: tankOverrideL },
          },
          include: { model: true },
        });
        return reply.code(201).send(toGarageDto(bike));
      },
    );

    app.patch(
      '/me/motorcycles/:id',
      {
        schema: {
          tags: ['garage'],
          params: idParams,
          body: updateUserMotorcycleBodySchema,
          response: { 200: userMotorcycleSchema },
        },
      },
      async (req) => {
        const bike = await findOwned(req.params.id, req.auth!.userId);
        const { tankOverrideL, ...rest } = req.body;
        const overrides = { ...((bike.overrides as Record<string, unknown>) ?? {}) };
        if (tankOverrideL === null) delete overrides.tankL;
        else if (tankOverrideL !== undefined) overrides.tankL = tankOverrideL;
        const updated = await prisma.userMotorcycle.update({
          where: { id: bike.id },
          data: { ...rest, overrides: overrides as object },
          include: { model: true },
        });
        return toGarageDto(updated);
      },
    );

    app.delete(
      '/me/motorcycles/:id',
      {
        schema: {
          tags: ['garage'],
          summary: 'Archive (rides keep their bike reference)',
          params: idParams,
          response: { 204: z.null() },
        },
      },
      async (req, reply) => {
        const bike = await findOwned(req.params.id, req.auth!.userId);
        await prisma.userMotorcycle.update({
          where: { id: bike.id },
          data: { archivedAt: new Date() },
        });
        return reply.code(204).send(null);
      },
    );
  };
