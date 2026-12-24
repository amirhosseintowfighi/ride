import { calibrate, mixedLitresPerKm, predictInterval } from '@ride/models';
import { fuelLogBodySchema, fuelLogsSchema, type FuelLogs } from '@ride/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { fuelBike } from '../garage/bike';
import type { Prisma } from '../generated/prisma/client';
import { AppError, conflict, notFound } from '../lib/errors';
import { DEFAULT_RIDER_KG } from '../trips/plan';
import { toGarageDto } from './garage';

const MAX_LOGS = 2000;
/** a phone with a clock that runs a little ahead */
const FUTURE_MS = 86_400_000;

const bikeParams = z.object({ id: z.string().uuid() });
const logParams = bikeParams.extend({ logId: z.string().uuid() });

/** Fill-ups of a bike. Every change recalculates the personal factor from all of them (PLAN §4). */
export const fuelLogRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prisma } = deps;
    app.addHook('preHandler', app.authenticate);

    const findOwned = async (tx: Prisma.TransactionClient, id: string, userId: string) => {
      // the row lock keeps two phones from calculating with each other's half-written fill-ups
      const [row] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "UserMotorcycle"
        WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid AND "archivedAt" IS NULL FOR UPDATE`;
      if (!row) throw notFound('bike_not_found');
    };

    const answer = async (tx: Prisma.TransactionClient, bikeId: string): Promise<FuelLogs> => {
      const bike = await tx.userMotorcycle.findUniqueOrThrow({
        where: { id: bikeId },
        include: { model: true, fuelLogs: { orderBy: [{ at: 'desc' }, { odometerKm: 'desc' }] } },
      });
      return {
        bike: toGarageDto(bike),
        logs: bike.fuelLogs.map((l) => ({
          id: l.id,
          liters: l.liters,
          odometerKm: l.odometerKm,
          fullTank: l.fullTank,
          at: l.at.toISOString(),
          rejected: l.rejectedReason as FuelLogs['logs'][number]['rejected'],
        })),
      };
    };

    const recalculate = async (tx: Prisma.TransactionClient, bikeId: string) => {
      const bike = await tx.userMotorcycle.findUniqueOrThrow({
        where: { id: bikeId },
        include: { model: true, user: true, fuelLogs: { orderBy: { at: 'asc' } } },
      });
      const load = {
        riderKg: bike.user.weightKg ?? DEFAULT_RIDER_KG,
        luggageKg: bike.luggageKg,
        passengerKg: 0,
      };
      const logs = bike.fuelLogs;
      const predict = predictInterval(logs, mixedLitresPerKm(fuelBike(bike), load));
      const c = calibrate(logs, predict);
      let full: number | null = null;
      for (const log of logs) {
        const rejectedReason =
          c.rejected.find((r) => r.at.getTime() === log.at.getTime())?.reason ?? null;
        const predictedLiters =
          log.fullTank && full !== null && log.odometerKm > full
            ? predict(full, log.odometerKm)
            : null;
        if (log.fullTank) full = log.odometerKm;
        if (rejectedReason !== log.rejectedReason || predictedLiters !== log.predictedLiters)
          await tx.fuelLog.update({
            where: { id: log.id },
            data: { rejectedReason, predictedLiters },
          });
      }
      await tx.userMotorcycle.update({
        where: { id: bikeId },
        data: {
          calibrationFactor: c.factor,
          calibrationN: c.n,
          calibrationKm: c.km,
          calibrationSpread: c.spread,
        },
      });
    };

    app.get(
      '/me/motorcycles/:id/fuel-logs',
      { schema: { tags: ['garage'], params: bikeParams, response: { 200: fuelLogsSchema } } },
      async (req) =>
        prisma.$transaction(async (tx) => {
          await findOwned(tx, req.params.id, req.auth!.userId);
          return answer(tx, req.params.id);
        }),
    );

    app.put(
      '/me/motorcycles/:id/fuel-logs/:logId',
      {
        schema: {
          tags: ['garage'],
          summary: 'Log or correct a fill-up (client-made id, safe to repeat)',
          params: logParams,
          body: fuelLogBodySchema,
          response: { 200: fuelLogsSchema },
        },
      },
      async (req) => {
        const { id: bikeId, logId } = req.params;
        const at = new Date(req.body.at);
        if (at.getTime() > Date.now() + FUTURE_MS) throw new AppError(422, 'fill_in_future');
        return prisma.$transaction(async (tx) => {
          await findOwned(tx, bikeId, req.auth!.userId);
          const existing = await tx.fuelLog.findUnique({ where: { id: logId } });
          if (existing && existing.userMotorcycleId !== bikeId) throw conflict('fuel_log_taken');
          if (
            !existing &&
            (await tx.fuelLog.count({ where: { userMotorcycleId: bikeId } })) >= MAX_LOGS
          )
            throw conflict('too_many_fuel_logs');
          const data = { ...req.body, at };
          await tx.fuelLog.upsert({
            where: { id: logId },
            create: { ...data, id: logId, userMotorcycleId: bikeId },
            update: data,
          });
          await recalculate(tx, bikeId);
          // the newest fill-up knows the odometer best, unless it is marked as a mistake
          const newest = await tx.fuelLog.findFirst({
            where: { userMotorcycleId: bikeId, rejectedReason: null },
            orderBy: { at: 'desc' },
          });
          if (newest?.id === logId)
            await tx.userMotorcycle.updateMany({
              where: {
                id: bikeId,
                OR: [{ odometerKm: null }, { odometerKm: { lt: newest.odometerKm } }],
              },
              data: { odometerKm: newest.odometerKm },
            });
          return answer(tx, bikeId);
        });
      },
    );

    app.delete(
      '/me/motorcycles/:id/fuel-logs/:logId',
      { schema: { tags: ['garage'], params: logParams, response: { 200: fuelLogsSchema } } },
      async (req) => {
        const { id: bikeId, logId } = req.params;
        return prisma.$transaction(async (tx) => {
          await findOwned(tx, bikeId, req.auth!.userId);
          await tx.fuelLog.deleteMany({ where: { id: logId, userMotorcycleId: bikeId } });
          await recalculate(tx, bikeId);
          return answer(tx, bikeId);
        });
      },
    );
  };
