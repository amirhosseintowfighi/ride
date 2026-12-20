import { Redis } from 'ioredis';
import type { AppConfig } from './config';
import { createPrisma, type PrismaClient } from './db/client';
import { createProviders, type Providers } from './providers';

/** Health probe for one backing service. Never throws; returns detail for /health/ready. */
export interface Probe {
  check(): Promise<{ ok: boolean; detail?: string }>;
}

export interface AppDeps {
  config: AppConfig;
  providers: Providers;
  probes: Record<string, Probe>;
  prisma?: PrismaClient;
  close(): Promise<void>;
}

export function createDeps(config: AppConfig, log: (msg: string) => void): AppDeps {
  const prisma = createPrisma(config.DATABASE_URL);
  const redis = new Redis(config.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  redis.on('error', () => {}); // surfaced via the probe instead of crashing the process

  return {
    config,
    prisma,
    providers: createProviders(config, log),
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
            if (redis.status === 'wait' || redis.status === 'end') await redis.connect();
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
