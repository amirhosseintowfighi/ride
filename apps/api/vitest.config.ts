import { defineConfig } from 'vitest/config';

/** the database, Redis and storage of docker-compose, or of CI */
function services() {
  try {
    process.loadEnvFile('../../.env');
  } catch {
    /* CI provides env */
  }
  return {
    DATABASE_URL: process.env.DATABASE_URL ?? '',
    REDIS_URL: process.env.REDIS_URL ?? '',
    S3_ENDPOINT: process.env.S3_ENDPOINT ?? '',
    S3_REGION: process.env.S3_REGION ?? '',
    S3_BUCKET: process.env.S3_BUCKET ?? '',
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID ?? '',
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY ?? '',
  };
}

/** these count every rider in the database, or change a setting that holds for everybody */
const ALONE = ['src/analytics.itest.ts', 'src/sponsorship.itest.ts', 'src/preview/seed.itest.ts'];

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.test.ts'], environment: 'node' } },
      {
        test: {
          name: 'live',
          include: ['src/**/*.live.ts'],
          environment: 'node',
          testTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'integration',
          include: ['src/**/*.itest.ts'],
          environment: 'node',
          env: services(),
          exclude: ALONE,
        },
      },
      {
        test: {
          // one after the other, with nothing else running at that moment
          name: 'integration-alone',
          include: ALONE,
          environment: 'node',
          env: services(),
          sequence: { groupOrder: 1 },
          maxWorkers: 1,
        },
      },
    ],
  },
});
