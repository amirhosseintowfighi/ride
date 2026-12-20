import { motorcycleModelSchema, type MotorcycleModel } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import type { MotorcycleModel as Row } from '../generated/prisma/client';
import { notFound } from '../lib/errors';

export function toModelDto(m: Row): MotorcycleModel {
  return {
    id: m.id,
    make: m.make,
    model: m.model,
    yearFrom: m.yearFrom ?? 0,
    yearTo: m.yearTo,
    category: m.category as MotorcycleModel['category'],
    tankL: m.tankL,
    reserveFraction: m.reserveFraction,
    massKg: m.massKg,
    massIncludesFuel: m.massIncludesFuel,
    cdA: m.cdA,
    crrAsphalt: m.crrAsphalt,
    crrUnpaved: m.crrUnpaved,
    etaEngine: m.etaEngine,
    etaDrivetrain: m.etaDrivetrain,
    auxPowerW: m.auxPowerW,
    idleLph: m.idleLph,
    paramSource: m.paramSource,
    specSource: m.specSource,
    notes: m.notes,
    source: m.source,
  };
}

/** Public read-only catalog (needed before sign-in completes, e.g. onboarding bike picker). */
export const catalogRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/motorcycle-models',
      { schema: { tags: ['catalog'], response: { 200: z.array(motorcycleModelSchema) } } },
      async () => {
        const rows = await deps.prisma.motorcycleModel.findMany({
          orderBy: [{ make: 'asc' }, { model: 'asc' }, { yearFrom: 'asc' }],
        });
        return rows.map(toModelDto);
      },
    );
    app.get(
      '/motorcycle-models/:id',
      {
        schema: {
          tags: ['catalog'],
          params: z.object({ id: z.string().uuid() }),
          response: { 200: motorcycleModelSchema },
        },
      },
      async (req) => {
        const m = await deps.prisma.motorcycleModel.findUnique({ where: { id: req.params.id } });
        if (!m) throw notFound();
        return toModelDto(m);
      },
    );
  };
