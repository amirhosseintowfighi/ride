import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/auth';
import { registerAuditMiddleware } from '../../plugins/audit';
import type { AppDeps } from '../../deps';
import { adminAdsRoutes } from './ads';
import { adminBusinessRoutes } from './business';
import { adminSponsorshipRoutes } from './sponsorship';
import { adminCatalogRoutes } from './catalog';
import { adminCommunityRoutes } from './community';
import { adminCuratedRoutes } from './curated';
import { adminPlaceRoutes } from './places';

/** Everything under /admin: authenticated, staff-only, and audited. */
export const adminRoutes =
  (deps: AppDeps): FastifyPluginAsyncZod =>
  async (app) => {
    registerAuditMiddleware(app, deps.prisma);
    app.addHook('preHandler', app.authenticate);
    app.addHook('preHandler', requirePermission('admin:access'));
    await app.register(adminCatalogRoutes(deps));
    await app.register(adminPlaceRoutes(deps));
    await app.register(adminCuratedRoutes(deps));
    await app.register(adminCommunityRoutes(deps));
    await app.register(adminAdsRoutes(deps));
    await app.register(adminBusinessRoutes(deps));
    await app.register(adminSponsorshipRoutes(deps));
  };
