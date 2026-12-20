import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Minimal valid env for unit tests (never real secrets). */
export const TEST_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_SECRET: 'test_jwt_secret_0123456789abcdefghijkl',
  OTP_PEPPER: 'test_otp_pepper_0123456789abcdefghijkl',
} as const;

export const tmpDir = (prefix = 'ride-') => mkdtempSync(join(tmpdir(), prefix));
