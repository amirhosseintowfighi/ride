import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
export const api = (...args: string[]) =>
  execFileSync(pnpm, ['--filter', '@ride/api', ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

/** one phone per test: the API enforces a 60 s OTP cooldown per phone */
const ACCOUNTS = {
  editor: [
    'E2E_EDITOR_PHONE',
    'E2E_EDITOR2_PHONE',
    'E2E_EDITOR3_PHONE',
    'E2E_PLACES_EDITOR_PHONE',
    'E2E_PLACES_EDITOR2_PHONE',
    'E2E_PLACES_EDITOR3_PHONE',
    'E2E_ROUTES_EDITOR_PHONE',
    'E2E_ROUTES_EDITOR2_PHONE',
    'E2E_ROUTES_EDITOR3_PHONE',
    'E2E_ADS_EDITOR_PHONE',
    'E2E_ADS_EDITOR2_PHONE',
    'E2E_BUSINESS_EDITOR_PHONE',
    'E2E_CAMPAIGN_EDITOR_PHONE',
  ],
  moderator: [
    'E2E_MODERATOR_PHONE',
    'E2E_PLACES_MOD_PHONE',
    'E2E_PLACES_MOD2_PHONE',
    'E2E_ROUTES_MOD_PHONE',
    'E2E_HAZARD_MOD_PHONE',
    'E2E_ANALYTICS_MOD_PHONE',
    'E2E_REPLIES_MOD_PHONE',
    'E2E_CAMPAIGN_MOD_PHONE',
  ],
  superadmin: ['E2E_SUPERADMIN_PHONE', 'E2E_VISUAL_PHONE', 'E2E_VISUAL2_PHONE'],
  rider: [
    'E2E_HAZARD_RIDER_PHONE',
    'E2E_BANNED_RIDER_PHONE',
    'E2E_RIDER_PHONE',
    'E2E_VISUAL_RIDER_PHONE',
    'E2E_OWNER_PHONE',
    'E2E_SPONSOR_PHONE',
    'E2E_OWNER_REVIEWER_PHONE',
    'E2E_ADS_RIDER_PHONE',
    'E2E_ADS_RIDER2_PHONE',
    'E2E_ROUTES_RIDER_PHONE',
    'E2E_ROUTES_RIDER2_PHONE',
  ],
};

/** Fresh accounts per run (random 0999… numbers) + cleared rate limits. Dev/test only. */
export default function globalSetup() {
  api('dev:reset-rate-limits');
  for (const [role, keys] of Object.entries(ACCOUNTS)) {
    const phones = keys.map(
      (key) => (process.env[key] = `0999${String(randomInt(0, 1e7)).padStart(7, '0')}`),
    );
    if (role !== 'rider') api('user:role', ...phones, role);
  }
}
