import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { AuthService } from './auth/service';
import type { AppDeps } from './deps';
import { AppError } from './lib/errors';
import { authPlugin, visitorPlugin } from './plugins/auth';
import { MockNotificationProvider } from './providers/notification';
import { accountRoutes } from './routes/account';
import { adminRoutes } from './routes/admin';
import { adsRoutes } from './routes/ads';
import { businessRoutes } from './routes/business';
import { sponsorshipRoutes } from './routes/sponsorship';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { curatedRoutes } from './routes/curated';
import { devRoutes } from './routes/dev';
import { fuelLogRoutes } from './routes/fuelLogs';
import { garageRoutes } from './routes/garage';
import { hazardRoutes } from './routes/hazards';
import { healthRoutes } from './routes/health';
import { meRoutes } from './routes/me';
import { packRoutes } from './routes/packs';
import { placeRoutes } from './routes/places';
import { geocodeRoutes } from './routes/geocode';
import { tripRoutes } from './routes/trips';
import { usageRoutes } from './routes/usage';
import { webRoutes } from './routes/web';

export async function buildApp(deps: AppDeps, opts: FastifyServerOptions = {}) {
  const app = Fastify({
    trustProxy: deps.config.TRUST_PROXY,
    ...opts,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.setErrorHandler((err, req, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) {
      return reply.code(400).send({
        error: 'validation_error',
        message: err.validation.map((v) => `${v.instancePath || '/'} ${v.message}`).join('; '),
      });
    }
    if (err instanceof AppError) {
      if (err.retryAfterS !== undefined) reply.header('retry-after', String(err.retryAfterS));
      return reply.code(err.statusCode).send({
        error: err.code,
        ...(err.message !== err.code ? { message: err.message } : {}),
        ...(err.retryAfterS !== undefined ? { retryAfterS: err.retryAfterS } : {}),
      });
    }
    const e = err as { code?: string; statusCode?: number; message: string };
    if (e.code === 'P2002') return reply.code(409).send({ error: 'already_exists' });
    if (e.statusCode && e.statusCode < 500) {
      return reply
        .code(e.statusCode)
        .send({ error: e.code?.toLowerCase() ?? 'bad_request', message: e.message });
    }
    req.log.error(err);
    return reply.code(500).send({ error: 'internal_error' });
  });

  await app.register(cors, {
    origin: deps.config.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Ride API',
        version: '0.1.0',
        description: 'ADV riding app API (see docs/PLAN.md)',
      },
      components: {
        securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      },
    },
    transform: jsonSchemaTransform,
  });
  // UI assets are served from the npm package — no CDN, works during internet shutdowns.
  await app.register(swaggerUi, { routePrefix: '/docs' });

  await app.register(visitorPlugin, { key: deps.config.WEB_API_KEY });
  await app.register(authPlugin, { deps });

  const auth = new AuthService({
    prisma: deps.prisma,
    notification: deps.providers.notification,
    limiter: deps.limiter,
    signAccess: (claims) => app.jwt.sign(claims),
    otpPepper: deps.config.OTP_PEPPER,
    otpTtlS: deps.config.OTP_TTL_S,
    accessTtlS: deps.config.ACCESS_TOKEN_TTL_S,
    refreshTtlDays: deps.config.REFRESH_TOKEN_TTL_DAYS,
  });

  await app.register(healthRoutes(deps));
  await app.register(authRoutes(auth));
  await app.register(meRoutes(deps));
  await app.register(accountRoutes(deps, auth));
  await app.register(garageRoutes(deps));
  await app.register(fuelLogRoutes(deps));
  await app.register(catalogRoutes(deps));
  await app.register(placeRoutes(deps));
  await app.register(curatedRoutes(deps));
  await app.register(hazardRoutes(deps));
  await app.register(usageRoutes(deps));
  await app.register(adsRoutes(deps));
  await app.register(webRoutes(deps));
  await app.register(businessRoutes(deps));
  await app.register(sponsorshipRoutes(deps));
  await app.register(packRoutes(deps));
  await app.register(tripRoutes(deps));
  await app.register(geocodeRoutes(deps));
  await app.register(adminRoutes(deps));

  if (
    deps.config.NODE_ENV !== 'production' &&
    deps.providers.notification instanceof MockNotificationProvider
  ) {
    await app.register(devRoutes(deps.providers.notification, deps.config.NODE_ENV));
  }

  app.addHook('onClose', async () => deps.close());
  return app;
}
