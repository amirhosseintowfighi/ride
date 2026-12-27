import { defineConfig, devices } from '@playwright/test';

/**
 * The public web against the real API (mocks for outside providers), PostGIS and Redis, as a
 * production build: caching and the security headers are not the same in `next dev`.
 * Needs `pnpm infra:up && pnpm db:migrate && pnpm db:seed` first.
 */
const API_PORT = 4101;
const WEB_PORT = 3201;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const SITE_URL = `http://localhost:${WEB_PORT}`;
const WEB_API_KEY = 'dev_only_e2e_web_key_0123456789abcdef';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  timeout: 45_000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: SITE_URL, trace: 'off' },
  // riders come from a phone
  projects: [{ name: 'phone', use: { ...devices['Pixel 7'] } }],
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
        WEB_URL: SITE_URL,
        WEB_API_KEY,
      },
    },
    {
      command: `pnpm exec next build && pnpm exec next start --port ${WEB_PORT}`,
      port: WEB_PORT,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { API_URL, SITE_URL, WEB_API_KEY, NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
