import { buildApp } from './app';
import { loadConfig } from './config';
import { createDeps } from './deps';
import { jobHandlers } from './jobs/handlers';
import { startWorker } from './jobs/queue';

const config = loadConfig();
const deps = createDeps(config, (msg) => console.warn(msg));
const app = await buildApp(deps, {
  logger:
    config.NODE_ENV === 'development'
      ? { level: config.LOG_LEVEL, transport: { target: 'pino-pretty' } }
      : { level: config.LOG_LEVEL },
});

const stopWorker = config.JOB_WORKER
  ? startWorker(deps.prisma, jobHandlers(deps), { log: (msg, e) => app.log.error({ err: e }, msg) })
  : async () => {};

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void stopWorker()
      .then(() => app.close())
      .then(() => process.exit(0));
  });
}

await app.listen({ port: config.API_PORT, host: config.API_HOST });
