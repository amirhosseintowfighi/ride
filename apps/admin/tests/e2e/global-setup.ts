import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
export const api = (...args: string[]) =>
  execFileSync(pnpm, ['--filter', '@ride/api', ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

/** Fresh staff accounts per run (random 0999… numbers) + cleared rate limits. Dev/test only. */
export default function globalSetup() {
  const phone = () => `0999${String(randomInt(0, 1e7)).padStart(7, '0')}`;

  api('dev:reset-rate-limits');
  // one phone per test: the API enforces a 60 s OTP cooldown per phone
  const moderator = phone();
  for (const key of [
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
  ]) {
    const p = phone();
    api('user:role', p, 'editor');
    process.env[key] = p;
  }
  api('user:role', moderator, 'moderator');
  process.env.E2E_MODERATOR_PHONE = moderator;
  for (const key of [
    'E2E_PLACES_MOD_PHONE',
    'E2E_PLACES_MOD2_PHONE',
    'E2E_ROUTES_MOD_PHONE',
    'E2E_HAZARD_MOD_PHONE',
    'E2E_ANALYTICS_MOD_PHONE',
    'E2E_REPLIES_MOD_PHONE',
    'E2E_CAMPAIGN_MOD_PHONE',
  ]) {
    const p = phone();
    api('user:role', p, 'moderator');
    process.env[key] = p;
  }
  const boss = phone();
  api('user:role', boss, 'superadmin');
  process.env.E2E_SUPERADMIN_PHONE = boss;
  process.env.E2E_HAZARD_RIDER_PHONE = phone();
  process.env.E2E_BANNED_RIDER_PHONE = phone();
  process.env.E2E_RIDER_PHONE = phone();
  process.env.E2E_OWNER_PHONE = phone();
  process.env.E2E_SPONSOR_PHONE = phone();
  process.env.E2E_OWNER_REVIEWER_PHONE = phone();
  process.env.E2E_ADS_RIDER_PHONE = phone();
  process.env.E2E_ADS_RIDER2_PHONE = phone();
  process.env.E2E_ROUTES_RIDER_PHONE = phone();
  process.env.E2E_ROUTES_RIDER2_PHONE = phone();
}
