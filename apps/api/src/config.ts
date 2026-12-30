import { z } from 'zod';
import { TERMS_REVIEWED } from '@ride/shared';
import { NESHAN_TESTED } from './providers/neshan';
import { ZARINPAL_TESTED } from './providers/zarinpal';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

/**
 * Every env var the API reads. Documented in docs/ENV.md — keep both in sync.
 * Provider values: `mock` always works offline; the other value is the real implementation.
 */
const baseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_HOST: z.string().default('127.0.0.1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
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
  /** none = only the ads sold directly in the admin; a real network comes after a privacy check */
  ADS_PROVIDER: z.enum(['mock', 'none']).default('mock'),
  /** for sponsorship campaigns; none = nothing can be bought */
  PAYMENT_PROVIDER: z.enum(['mock', 'none', 'zarinpal']).default('mock'),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),

  MOCK_WEATHER_SCENARIO: z.enum(['fair', 'windy', 'storm']).default('fair'),
  LOCAL_STORAGE_DIR: z.string().default('storage'),

  NESHAN_API_KEY: z.string().default(''),
  KAVENEGAR_API_KEY: z.string().default(''),
  KAVENEGAR_OTP_TEMPLATE: z.string().default(''),
  ZARINPAL_MERCHANT_ID: z.string().default(''),
  /** true = their test server, no money moves */
  ZARINPAL_SANDBOX: bool.default(true),
  /** these two only for refunds, which the sandbox doesn't have */
  ZARINPAL_ACCESS_TOKEN: z.string().default(''),
  ZARINPAL_TERMINAL_ID: z.string().default(''),
  OPEN_METEO_BASE_URL: z.string().url().default('https://api.open-meteo.com'),
  S3_ENDPOINT: z.string().default(''),
  S3_REGION: z.string().default(''),
  S3_BUCKET: z.string().default(''),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),

  /** address of apps/web; links shared from a phone are sent on to it. Empty = the plain page here */
  WEB_URL: z.url().or(z.literal('')).default(''),
  /** shared with apps/web only, which then may say for which visitor it asks (rate limits) */
  WEB_API_KEY: z.string().min(32).or(z.literal('')).default(''),

  HAZARD_CHECKPOINT_ENABLED: bool,

  // ── auth ──
  /** HS256 signing key for access tokens. ≥32 chars. */
  JWT_SECRET: z.string().min(32),
  /** HMAC key for OTP hashes, so a DB leak does not reveal codes. ≥32 chars, distinct from JWT_SECRET. */
  OTP_PEPPER: z.string().min(32),
  ACCESS_TOKEN_TTL_S: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(180).default(30),
  OTP_TTL_S: z.coerce.number().int().min(60).max(600).default(120),
  /** Set when running behind ArvanCloud/nginx so req.ip is the client IP (per-IP rate limits). */
  TRUST_PROXY: bool,
  /** run the background job worker (photo thumbnails, …) inside the API process */
  JOB_WORKER: bool.default(true),
});

export const envSchema = baseSchema.superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production') {
    for (const issue of productionViolations(env)) ctx.addIssue({ code: 'custom', ...issue });
  }
  if (env.JWT_SECRET === env.OTP_PEPPER) {
    ctx.addIssue({ code: 'custom', path: ['OTP_PEPPER'], message: 'must differ from JWT_SECRET' });
  }
  const needsKey: [boolean, keyof typeof env][] = [
    [env.GEOCODING_PROVIDER === 'neshan' || env.ROUTING_PROVIDER === 'neshan', 'NESHAN_API_KEY'],
    [env.NOTIFICATION_PROVIDER === 'kavenegar', 'KAVENEGAR_API_KEY'],
    ...(['ZARINPAL_MERCHANT_ID', 'WEB_URL'] as const).map(
      (k) => [env.PAYMENT_PROVIDER === 'zarinpal', k] as [boolean, keyof typeof env],
    ),
    ...(['ZARINPAL_ACCESS_TOKEN', 'ZARINPAL_TERMINAL_ID'] as const).map(
      (k) =>
        [env.PAYMENT_PROVIDER === 'zarinpal' && !env.ZARINPAL_SANDBOX, k] as [
          boolean,
          keyof typeof env,
        ],
    ),
    ...(
      ['S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const
    ).map((k) => [env.STORAGE_PROVIDER === 's3', k] as [boolean, keyof typeof env]),
  ];
  for (const [needed, key] of needsKey) {
    if (needed && !env[key])
      ctx.addIssue({ code: 'custom', path: [key], message: 'required by selected provider' });
  }
});

export type AppConfig = z.infer<typeof envSchema>;

type Env = z.infer<typeof baseSchema>;

/**
 * Production boot guard (D-022). In production the API refuses to start with:
 * - any mock provider: mocks either expose secrets (OTP codes) or return fabricated data.
 * - the development secrets shipped in .env.example.
 */
export function productionViolations(env: Env): { path: string[]; message: string }[] {
  const out: { path: string[]; message: string }[] = [];
  const mockable = [
    'TILE_PROVIDER',
    'GEOCODING_PROVIDER',
    'ROUTING_PROVIDER',
    'ELEVATION_PROVIDER',
    'ROAD_ATTRIBUTES_PROVIDER',
    'WEATHER_PROVIDER',
    'NOTIFICATION_PROVIDER',
    'ADS_PROVIDER',
    'PAYMENT_PROVIDER',
  ] as const;
  for (const key of mockable) {
    if (env[key] === 'mock')
      out.push({ path: [key], message: 'mock providers are not allowed in production' });
  }
  if (env.PAYMENT_PROVIDER === 'zarinpal' && !ZARINPAL_TESTED)
    out.push({
      path: ['PAYMENT_PROVIDER'],
      message: 'zarinpal has not been tested live yet (docs/manual-tests/W7.md)',
    });
  if (env.PAYMENT_PROVIDER === 'zarinpal' && !TERMS_REVIEWED)
    out.push({ path: ['PAYMENT_PROVIDER'], message: 'a lawyer has not reviewed /terms yet' });
  for (const key of ['GEOCODING_PROVIDER', 'ROUTING_PROVIDER'] as const) {
    if (env[key] === 'neshan' && !NESHAN_TESTED)
      out.push({
        path: [key],
        message: 'neshan has not been tested live yet (docs/manual-tests/M3b.md)',
      });
  }
  if (env.STORAGE_PROVIDER === 's3' && /dev_only|change_me/i.test(env.S3_SECRET_ACCESS_KEY)) {
    out.push({ path: ['S3_SECRET_ACCESS_KEY'], message: 'development secret used in production' });
  }
  for (const key of ['JWT_SECRET', 'OTP_PEPPER', 'WEB_API_KEY'] as const) {
    if (/dev_only|change_me/i.test(env[key]))
      out.push({ path: [key], message: 'development secret used in production' });
  }
  // without the key all visitors of the web panel would share one limit
  if (env.WEB_URL && !env.WEB_API_KEY)
    out.push({ path: ['WEB_API_KEY'], message: 'required with WEB_URL' });
  return out;
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}\nSee docs/ENV.md`);
  }
  return parsed.data;
}
