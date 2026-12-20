import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: 'tests/smoke',
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 120_000,
    // point at a port where nothing listens, so the "API unreachable" state is deterministic
    env: { API_URL: 'http://127.0.0.1:4999', NEXT_TELEMETRY_DISABLED: '1' },
  },
});
