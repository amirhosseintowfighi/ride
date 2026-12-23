import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadConfig } from './config';
import type { AppDeps } from './deps';
import { createPrisma } from './db/client';
import { MemoryRateLimiter } from './lib/rateLimiter';
import { createProviders } from './providers';
import { TEST_ENV, tmpDir } from './test/helpers';

function fakeDeps(probeOk: Record<string, boolean>): AppDeps {
  const config = loadConfig({ ...TEST_ENV, LOCAL_STORAGE_DIR: tmpDir() });
  return {
    config,
    providers: createProviders(config),
    prisma: createPrisma(config.DATABASE_URL), // lazy: never connects in these tests
    limiter: new MemoryRateLimiter(),
    cache: { get: async () => null, set: async () => {} },
    probes: Object.fromEntries(
      Object.entries(probeOk).map(([k, ok]) => [
        k,
        { check: async () => ({ ok, detail: ok ? undefined : 'down' }) },
      ]),
    ),
    close: async () => {},
  };
}

describe('API app', () => {
  it('GET /health lists active providers', async () => {
    const app = await buildApp(fakeDeps({}));
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'ok',
      providers: { routing: 'mock', storage: 'local' },
      flags: { hazardCheckpoint: false },
    });
    await app.close();
  });

  it('GET /health/ready is 200 when all probes pass, 503 otherwise', async () => {
    const ok = await buildApp(fakeDeps({ postgres: true, redis: true }));
    expect((await ok.inject({ url: '/health/ready' })).statusCode).toBe(200);
    await ok.close();

    const bad = await buildApp(fakeDeps({ postgres: true, redis: false }));
    const res = await bad.inject({ url: '/health/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'degraded', checks: { redis: { ok: false } } });
    await bad.close();
  });

  it('serves an OpenAPI document and the docs UI', async () => {
    const app = await buildApp(fakeDeps({}));
    const spec = await app.inject({ url: '/docs/json' });
    expect(spec.statusCode).toBe(200);
    expect(Object.keys(spec.json().paths)).toEqual(
      expect.arrayContaining(['/health', '/health/ready']),
    );
    expect((await app.inject({ url: '/docs' })).statusCode).toBeLessThan(400);
    await app.close();
  });
});
