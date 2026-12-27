import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const api = (...args: string[]) =>
  execFileSync(pnpm, ['--filter', '@ride/api', ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

/** One fresh member of staff per run (a random 0999… number), and no limits left over. */
export default function globalSetup() {
  api('dev:reset-rate-limits');
  const phone = `0999${String(randomInt(0, 1e7)).padStart(7, '0')}`;
  api('user:role', phone, 'editor');
  process.env.E2E_EDITOR_PHONE = phone;
}
