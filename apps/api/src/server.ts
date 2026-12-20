import { buildApp } from './app';
import { loadConfig } from './config';
import { createDeps } from './deps';

const config = loadConfig();
const app = await buildApp(
  createDeps(config, (msg) => console.warn(msg)),
  {
    logger:
      config.NODE_ENV === 'development'
        ? { level: config.LOG_LEVEL, transport: { target: 'pino-pretty' } }
        : { level: config.LOG_LEVEL },
  },
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: config.API_PORT, host: config.API_HOST });
