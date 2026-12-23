import { randomInt } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { expect } from 'vitest';
import { buildApp } from '../app';
import { loadConfig } from '../config';
import { createDeps, type AppDeps } from '../deps';
import { tmpDir } from './helpers';

export type Role = 'rider' | 'moderator' | 'editor' | 'superadmin';

/** A real API (Postgres, Redis, local storage in a temp dir) plus sign-in helpers for itests. */
export async function harness(env: Record<string, string> = {}) {
  const config = loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    LOCAL_STORAGE_DIR: tmpDir(),
    JOB_WORKER: 'false',
    ...env,
  });
  const deps: AppDeps = createDeps(config, () => {});
  const app: FastifyInstance = await buildApp(deps);
  const phones: string[] = [];

  const newPhone = () => {
    const p = `+9899${String(randomInt(0, 1e8)).padStart(8, '0')}`;
    phones.push(p);
    return p;
  };
  const newIp = () => `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;

  async function signIn(phone = newPhone()) {
    const ip = newIp();
    const req = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone },
      remoteAddress: ip,
    });
    expect(req.statusCode).toBe(202);
    const { code } = (
      await app.inject({ url: `/dev/otp?phone=${encodeURIComponent(phone)}` })
    ).json() as { code: string };
    const r = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone, code },
      remoteAddress: ip,
    });
    expect(r.statusCode).toBe(200);
    return r.json() as { accessToken: string; refreshToken: string; user: { id: string } };
  }

  /** returns auth headers for a fresh user with this role */
  async function as(role: Role) {
    const s = await signIn();
    await deps.prisma.user.update({ where: { id: s.user.id }, data: { role } });
    return { authorization: `Bearer ${s.accessToken}` };
  }

  async function close() {
    await deps.prisma.user.deleteMany({ where: { phoneE164: { in: phones } } });
    await deps.prisma.otpChallenge.deleteMany({ where: { phoneE164: { in: phones } } });
    await app.close();
  }

  return { app, deps, signIn, as, close };
}
