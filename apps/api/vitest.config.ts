import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.test.ts'], environment: 'node' } },
      {
        test: {
          name: 'integration',
          include: ['src/**/*.itest.ts'],
          environment: 'node',
          env: (() => {
            try {
              process.loadEnvFile('../../.env');
            } catch {
              /* CI provides env */
            }
            return {
              DATABASE_URL: process.env.DATABASE_URL ?? '',
              REDIS_URL: process.env.REDIS_URL ?? '',
            };
          })(),
        },
      },
    ],
  },
});
