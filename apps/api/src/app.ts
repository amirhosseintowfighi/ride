import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AppDeps } from './deps';
import { healthRoutes } from './routes/health';

export async function buildApp(deps: AppDeps, opts: FastifyServerOptions = {}) {
  const app = Fastify(opts).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin: deps.config.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Ride API',
        version: '0.0.0',
        description: 'ADV riding app API (see docs/PLAN.md)',
      },
    },
    transform: jsonSchemaTransform,
  });
  // UI assets are served from the npm package — no CDN, works during internet shutdowns.
  await app.register(swaggerUi, { routePrefix: '/docs' });

  await app.register(healthRoutes(deps));

  app.addHook('onClose', async () => deps.close());
  return app;
}
