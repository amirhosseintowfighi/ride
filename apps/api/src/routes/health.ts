import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { providerNames } from '../providers';
import type { AppDeps } from '../deps';

const probeResult = z.object({ ok: z.boolean(), detail: z.string().optional() });

export const healthRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/health',
      {
        schema: {
          tags: ['health'],
          summary: 'Liveness: process is up; lists which provider implementations are active',
          response: {
            200: z.object({
              status: z.literal('ok'),
              uptimeS: z.number(),
              providers: z.record(z.string(), z.string()),
              flags: z.object({ hazardCheckpoint: z.boolean() }),
            }),
          },
        },
      },
      async () => ({
        status: 'ok' as const,
        uptimeS: Math.round(process.uptime()),
        providers: providerNames(deps.providers),
        flags: { hazardCheckpoint: deps.config.HAZARD_CHECKPOINT_ENABLED },
      }),
    );

    app.get(
      '/health/ready',
      {
        schema: {
          tags: ['health'],
          summary: 'Readiness: database (PostGIS) and Redis reachable',
          response: {
            200: z.object({
              status: z.literal('ready'),
              checks: z.record(z.string(), probeResult),
            }),
            503: z.object({
              status: z.literal('degraded'),
              checks: z.record(z.string(), probeResult),
            }),
          },
        },
      },
      async (_req, reply) => {
        const entries = await Promise.all(
          Object.entries(deps.probes).map(
            async ([name, probe]) => [name, await probe.check()] as const,
          ),
        );
        const checks = Object.fromEntries(entries);
        const allOk = entries.every(([, r]) => r.ok);
        return allOk
          ? reply.code(200).send({ status: 'ready' as const, checks })
          : reply.code(503).send({ status: 'degraded' as const, checks });
      },
    );
  };
