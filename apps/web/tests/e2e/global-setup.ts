import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const api = (...args: string[]) =>
  execFileSync(pnpm, ['--filter', '@ride/api', ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

/** Fresh staff per run (random 0999… numbers), and no limits left over. */
export default function globalSetup() {
  api('dev:reset-rate-limits');
  for (const [key, role] of [
    ['E2E_EDITOR_PHONE', 'editor'],
    ['E2E_BOSS_PHONE', 'superadmin'],
    ['E2E_BOSS_PHONE2', 'superadmin'],
  ] as const) {
    const phone = `0999${String(randomInt(0, 1e7)).padStart(7, '0')}`;
    api('user:role', phone, role);
    process.env[key] = phone;
  }
}
