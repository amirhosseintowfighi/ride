import { execFileSync } from 'node:child_process';
import { newPhone, tokenOf } from './helpers';

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const api = (...args: string[]) =>
  execFileSync(pnpm, ['--filter', '@ride/api', ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

/** Fresh staff per run (random 0999… numbers), and no limits left over. */
export default async function globalSetup() {
  api('dev:reset-rate-limits');
  for (const [key, role] of [
    ['EDITOR', 'editor'],
    ['BOSS', 'superadmin'],
    ['BOSS2', 'superadmin'],
  ] as const) {
    const phone = newPhone();
    api('user:role', phone, role);
    process.env[`E2E_${key}_TOKEN`] = await tokenOf(phone);
  }
}
