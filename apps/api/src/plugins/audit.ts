import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const toJson = (v: unknown): Prisma.InputJsonValue | undefined =>
  v === undefined || v === null
    ? undefined
    : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue);

/**
 * Run an admin mutation and its audit entry in ONE transaction: either both are stored or neither.
 */
export async function audited<T>(
  req: FastifyRequest,
  prisma: PrismaClient,
  fn: (
    tx: Prisma.TransactionClient,
  ) => Promise<{ result: T; entityId: string; before?: unknown; after?: unknown }>,
): Promise<T> {
  const cfg = req.routeOptions.config.audit;
  if (!cfg) throw new Error(`route ${req.routeOptions.url} has no audit config`);
  return prisma.$transaction(async (tx) => {
    const r = await fn(tx);
    await tx.auditLog.create({
      data: {
        actorId: req.auth?.userId ?? null,
        action: cfg.action,
        entityType: cfg.entityType,
        entityId: r.entityId,
        before: toJson(r.before),
        after: toJson(r.after),
        ip: req.ip,
      },
    });
    req.auditWritten = true;
    return r.result;
  });
}

/**
 * Audit middleware for the /admin scope:
 * 1. Boot-time: every mutating route must declare `config.audit`, or registration throws.
 * 2. Request-time safety net: a successful mutation whose handler did not call audited() still
 *    gets a minimal entry (and a warning), so no admin mutation is ever unlogged.
 */
export function registerAuditMiddleware(app: FastifyInstance, prisma: PrismaClient): void {
  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (methods.some((m) => MUTATING.has(m)) && !route.config?.audit) {
      throw new Error(`Admin route ${methods.join(',')} ${route.url} is missing config.audit`);
    }
  });

  app.addHook('onSend', async (req, reply, payload) => {
    if (!MUTATING.has(req.method) || reply.statusCode >= 400 || req.auditWritten) return payload;
    const cfg = req.routeOptions.config.audit!;
    req.log.warn(
      { route: req.routeOptions.url },
      'admin mutation without audited(); writing fallback audit entry',
    );
    await prisma.auditLog.create({
      data: {
        actorId: req.auth?.userId ?? null,
        action: cfg.action,
        entityType: cfg.entityType,
        entityId: (req.params as { id?: string } | undefined)?.id ?? null,
        ip: req.ip,
      },
    });
    req.auditWritten = true;
    return payload;
  });
}
