import type { Redis } from 'ioredis';

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  /** seconds until the window resets (0 when allowed and fresh) */
  retryAfterS: number;
}

/** Fixed-window counter. Keys are namespaced by the caller, e.g. "otp:req:phone:+98912…". */
export interface RateLimiter {
  hit(key: string, limit: number, windowS: number): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
}

export class RedisRateLimiter implements RateLimiter {
  constructor(
    private readonly redis: Redis,
    private readonly prefix = 'rl:',
  ) {}

  async hit(key: string, limit: number, windowS: number): Promise<RateLimitResult> {
    const k = this.prefix + key;
    const res = await this.redis.multi().incr(k).expire(k, windowS, 'NX').ttl(k).exec();
    if (!res) throw new Error('rate limiter transaction aborted');
    const count = Number(res[0]?.[1]);
    const ttl = Math.max(0, Number(res[2]?.[1]));
    return { allowed: count <= limit, count, retryAfterS: count <= limit ? 0 : ttl };
  }

  async reset(key: string): Promise<void> {
    await this.redis.del(this.prefix + key);
  }
}

/** In-process implementation for unit tests and single-process dev without Redis. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  async hit(key: string, limit: number, windowS: number): Promise<RateLimitResult> {
    const t = this.now();
    let w = this.windows.get(key);
    if (!w || w.resetAt <= t) {
      w = { count: 0, resetAt: t + windowS * 1000 };
      this.windows.set(key, w);
    }
    w.count += 1;
    const allowed = w.count <= limit;
    return {
      allowed,
      count: w.count,
      retryAfterS: allowed ? 0 : Math.ceil((w.resetAt - t) / 1000),
    };
  }

  async reset(key: string): Promise<void> {
    this.windows.delete(key);
  }
}
