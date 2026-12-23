import { Redis } from 'ioredis';
import type { AppConfig } from './config';
import { createPrisma, type PrismaClient } from './db/client';
import { RedisRateLimiter, type RateLimiter } from './lib/rateLimiter';
import { createProviders, type Providers } from './providers';

/** Health probe for one backing service. Never throws; returns detail for /health/ready. */
export interface Probe {
  check(): Promise<{ ok: boolean; detail?: string }>;
}

export interface Cache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlS: number): Promise<void>;
}

export interface AppDeps {
  config: AppConfig;
  providers: Providers;
  probes: Record<string, Probe>;
  prisma: PrismaClient;
  limiter: RateLimiter;
  /** plans that were shown but not saved yet */
  cache: Cache;
  close(): Promise<void>;
}

export function createDeps(config: AppConfig, log: (msg: string) => void): AppDeps {
  const prisma = createPrisma(config.DATABASE_URL);
  // Connect eagerly; commands issued before the connection is up are queued (offline queue),
  // and fail after one retry when Redis is down, so OTP requests fail closed (5xx), never open.
  const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
  redis.on('error', () => {}); // surfaced via the probe instead of crashing the process

  return {
    config,
    prisma,
    providers: createProviders(config, log, prisma),
    limiter: new RedisRateLimiter(redis),
    cache: {
      get: (key) => redis.get(`cache:${key}`),
      set: async (key, value, ttlS) => {
        await redis.set(`cache:${key}`, value, 'EX', ttlS);
      },
    },
    probes: {
      postgres: {
        async check() {
          try {
            const rows = await prisma.$queryRaw<{ v: string }[]>`SELECT postgis_lib_version() AS v`;
            return { ok: true, detail: `postgis ${rows[0]?.v}` };
          } catch (e) {
            return { ok: false, detail: (e as Error).message.split('\n')[0] };
          }
        },
      },
      redis: {
        async check() {
          try {
            return { ok: (await redis.ping()) === 'PONG' };
          } catch (e) {
            return { ok: false, detail: (e as Error).message };
          }
        },
      },
    },
    async close() {
      await prisma.$disconnect();
      redis.disconnect();
    },
  };
}
