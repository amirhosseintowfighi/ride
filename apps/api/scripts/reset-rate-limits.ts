/**
 * DEV/TEST ONLY: clear OTP rate-limit counters (used by the admin E2E global setup so repeated
 * local runs from 127.0.0.1 don't hit the per-IP limit). Refuses to run in production.
 */
import { Redis } from 'ioredis';
import { assertNotProduction } from '../src/lib/devGuard';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* env from environment */
}
assertNotProduction('reset-rate-limits', process.env.NODE_ENV);

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
let n = 0;
for await (const keys of redis.scanStream({ match: 'rl:*', count: 500 })) {
  if ((keys as string[]).length) n += await redis.del(...(keys as string[]));
}
console.warn(`cleared ${n} rate-limit keys`);
redis.disconnect();
