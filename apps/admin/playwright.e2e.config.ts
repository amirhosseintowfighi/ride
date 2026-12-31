import { defineConfig, devices } from '@playwright/test';

/**
 * Full-stack E2E: real API (mocks for external providers) + PostGIS + Redis + admin.
 * Needs `pnpm infra:up && pnpm db:migrate` first. Run via `pnpm test:integration` at the root.
 */
const API_PORT = 4100;
const ADMIN_PORT = 3200;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
/** riders in these tests come through the web panel, each from an address of their own */
export const WEB_API_KEY = 'dev_only_e2e_web_key_0123456789abcdef';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${ADMIN_PORT}`, trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'pnpm --filter @ride/api start',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        API_PORT: String(API_PORT),
        NODE_ENV: 'test',
        LOG_LEVEL: 'warn',
        WEB_API_KEY,
        CORS_ORIGINS: `http://localhost:${ADMIN_PORT}`,
      },
    },
    {
      command: `pnpm exec next dev --port ${ADMIN_PORT}`,
      port: ADMIN_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { API_URL, NEXT_PUBLIC_API_URL: API_URL, NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
