import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '../generated/prisma/client';
import { MockNotificationProvider } from '../providers/notification';
import { devRoutes } from '../routes/dev';
import { registerAuditMiddleware } from './audit';

describe('boot-time guards', () => {
  it('an admin mutation route without config.audit fails at boot', async () => {
    const boot = async () => {
      const app = Fastify();
      await app.register(async (scope) => {
        registerAuditMiddleware(scope, {} as PrismaClient);
        scope.get('/admin/ok', async () => 'read is fine');
        scope.post('/admin/forgot-audit', async () => 'nope');
      });
      await app.ready();
    };
    await expect(boot()).rejects.toThrow(/missing config.audit/);
  });

  it('an audited admin mutation route boots', async () => {
    const app = Fastify();
    await app.register(async (scope) => {
      registerAuditMiddleware(scope, {} as PrismaClient);
      scope.post(
        '/admin/x',
        { config: { audit: { action: 'x.create', entityType: 'X' } } },
        async () => 'ok',
      );
    });
    await expect(app.ready()).resolves.toBeDefined();
  });

  it('GET /dev/otp refuses to register in production (boot failure)', async () => {
    const boot = async () => {
      const app = Fastify();
      await app.register(devRoutes(new MockNotificationProvider(), 'production'));
      await app.ready();
    };
    await expect(boot()).rejects.toThrow(/development-only/);
  });
});
