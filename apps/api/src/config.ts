import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

/**
 * Every env var the API reads. Documented in docs/ENV.md — keep both in sync.
 * Provider values: `mock` always works offline; the other value is the real implementation.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4000),
    API_HOST: z.string().default('127.0.0.1'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),

    DATABASE_URL: z.string().url(),
    REDIS_URL: z.string().url().default('redis://localhost:6379'),

    TILE_PROVIDER: z.enum(['mock', 'pmtiles']).default('mock'),
    GEOCODING_PROVIDER: z.enum(['mock', 'neshan']).default('mock'),
    ROUTING_PROVIDER: z.enum(['mock', 'neshan']).default('mock'),
    ELEVATION_PROVIDER: z.enum(['mock', 'open-meteo']).default('mock'),
    ROAD_ATTRIBUTES_PROVIDER: z.enum(['mock', 'postgis-osm']).default('mock'),
    WEATHER_PROVIDER: z.enum(['mock', 'open-meteo']).default('mock'),
    NOTIFICATION_PROVIDER: z.enum(['mock', 'kavenegar']).default('mock'),
    PAYMENT_PROVIDER: z.enum(['mock', 'zarinpal']).default('mock'),
    STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),

    MOCK_WEATHER_SCENARIO: z.enum(['fair', 'windy', 'storm']).default('fair'),
    MOCK_PAYMENT_MODE: z.enum(['succeed', 'fail']).default('succeed'),
    LOCAL_STORAGE_DIR: z.string().default('storage'),

    NESHAN_API_KEY: z.string().default(''),
    KAVENEGAR_API_KEY: z.string().default(''),
    KAVENEGAR_OTP_TEMPLATE: z.string().default(''),
    OPEN_METEO_BASE_URL: z.string().url().default('https://api.open-meteo.com'),
    S3_ENDPOINT: z.string().default(''),
    S3_REGION: z.string().default(''),
    S3_BUCKET: z.string().default(''),
    S3_ACCESS_KEY_ID: z.string().default(''),
    S3_SECRET_ACCESS_KEY: z.string().default(''),

    HAZARD_CHECKPOINT_ENABLED: bool,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.NOTIFICATION_PROVIDER === 'mock') {
      ctx.addIssue({
        code: 'custom',
        path: ['NOTIFICATION_PROVIDER'],
        message: 'mock notifications log OTP codes; not allowed in production',
      });
    }
    const needsKey: [boolean, keyof typeof env][] = [
      [env.GEOCODING_PROVIDER === 'neshan' || env.ROUTING_PROVIDER === 'neshan', 'NESHAN_API_KEY'],
      [env.NOTIFICATION_PROVIDER === 'kavenegar', 'KAVENEGAR_API_KEY'],
    ];
    for (const [needed, key] of needsKey) {
      if (needed && !env[key])
        ctx.addIssue({ code: 'custom', path: [key], message: 'required by selected provider' });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}\nSee docs/ENV.md`);
  }
  return parsed.data;
}
