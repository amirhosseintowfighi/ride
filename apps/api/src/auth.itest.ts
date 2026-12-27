/**
 * End-to-end API flows against real PostGIS + Redis (infra/docker-compose.yml).
 * Run: pnpm infra:up && pnpm db:migrate && pnpm test:integration
 */
import { randomInt } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadConfig } from './config';
import { createDeps, type AppDeps } from './deps';
import { tmpDir } from './test/helpers';

let app: FastifyInstance;
let deps: AppDeps;
const phones: string[] = [];
let modelId = '';

const newPhone = () => {
  const p = `+9899${String(randomInt(0, 1e8)).padStart(8, '0')}`;
  phones.push(p);
  return p;
};
const newIp = () => `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
const local = (e164: string) => `0${e164.slice(3)}`;

async function requestCode(phone: string, ip = newIp()) {
  return app.inject({
    method: 'POST',
    url: '/auth/otp/request',
    payload: { phone: local(phone) },
    remoteAddress: ip,
  });
}
async function devCode(phone: string): Promise<string> {
  const r = await app.inject({ url: `/dev/otp?phone=${encodeURIComponent(phone)}` });
  return r.json().code;
}
async function signIn(phone = newPhone()) {
  const ip = newIp();
  expect((await requestCode(phone, ip)).statusCode).toBe(202);
  const code = await devCode(phone);
  const r = await app.inject({
    method: 'POST',
    url: '/auth/otp/verify',
    payload: { phone, code },
    remoteAddress: ip,
  });
  expect(r.statusCode).toBe(200);
  return r.json() as { accessToken: string; refreshToken: string; user: { id: string } };
}
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
async function asRole(role: 'rider' | 'moderator' | 'editor' | 'superadmin') {
  const s = await signIn();
  await deps.prisma.user.update({ where: { id: s.user.id }, data: { role } });
  return s;
}

beforeAll(async () => {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test', LOCAL_STORAGE_DIR: tmpDir() });
  deps = createDeps(config, () => {});
  app = await buildApp(deps);
  const m = await deps.prisma.motorcycleModel.create({
    data: {
      make: 'TestMake',
      model: `IT-${Date.now()}`,
      yearFrom: 2020,
      category: 'adventure',
      tankL: 20,
      massKg: 200,
      cdA: 0.6,
      crrAsphalt: 0.02,
      crrUnpaved: 0.045,
      etaEngine: 0.23,
      etaDrivetrain: 0.9,
      source: 'mock',
    },
  });
  modelId = m.id;
});

afterAll(async () => {
  await deps.prisma.userMotorcycle.deleteMany({ where: { modelId } });
  await deps.prisma.motorcycleModel.deleteMany({
    where: { OR: [{ id: modelId }, { make: 'ITMake' }] },
  });
  await deps.prisma.user.deleteMany({ where: { phoneE164: { in: phones } } });
  await deps.prisma.otpChallenge.deleteMany({ where: { phoneE164: { in: phones } } });
  await app.close();
});

describe('OTP sign-in', () => {
  it('signs up a new rider, stores only a hashed code, and serves /me', async () => {
    const phone = newPhone();
    const ip = newIp();
    const req = await requestCode(phone, ip);
    expect(req.statusCode).toBe(202);
    expect(req.json()).toMatchObject({ expiresInS: 120, resendAfterS: 60 });

    const code = await devCode(phone);
    const row = await deps.prisma.otpChallenge.findFirstOrThrow({ where: { phoneE164: phone } });
    expect(row.codeHash).not.toContain(code);
    expect(row.codeHash).toMatch(/^[a-f0-9]{64}$/);

    // Persian digits in the code are accepted
    const persian = code.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!);
    const v = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone, code: persian },
      remoteAddress: ip,
    });
    expect(v.statusCode).toBe(200);
    const tokens = v.json();
    expect(tokens.user).toMatchObject({ phoneE164: phone, role: 'rider' });

    const me = await app.inject({ url: '/me', headers: bearer(tokens.accessToken) });
    expect(me.statusCode).toBe(200);
    expect(me.json().phoneE164).toBe(phone);
  });

  it('a code works once', async () => {
    const phone = newPhone();
    await requestCode(phone);
    const code = await devCode(phone);
    const first = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      remoteAddress: newIp(),
      payload: { phone, code },
    });
    expect(first.statusCode).toBe(200);
    const again = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      remoteAddress: newIp(),
      payload: { phone, code },
    });
    expect(again.json().error).toBe('code_expired');
  });

  it('locks the code after 5 wrong attempts, even if the 6th is right', async () => {
    const phone = newPhone();
    await requestCode(phone);
    const code = await devCode(phone);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      const r = await app.inject({
        method: 'POST',
        url: '/auth/otp/verify',
        remoteAddress: newIp(),
        payload: { phone, code: wrong },
      });
      expect(r.json().error).toBe('invalid_code');
    }
    const r = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      remoteAddress: newIp(),
      payload: { phone, code },
    });
    expect(r.json().error).toBe('too_many_attempts');
  });

  it('rate-limits per phone (60 s cooldown) with Retry-After', async () => {
    const phone = newPhone();
    expect((await requestCode(phone)).statusCode).toBe(202);
    const second = await requestCode(phone);
    expect(second.statusCode).toBe(429);
    expect(Number(second.headers['retry-after'])).toBeGreaterThan(0);
    expect(second.json()).toMatchObject({ error: 'rate_limited' });
  });

  it('rate-limits per IP (20 requests/hour across phones)', async () => {
    const ip = newIp();
    for (let i = 0; i < 20; i++) expect((await requestCode(newPhone(), ip)).statusCode).toBe(202);
    expect((await requestCode(newPhone(), ip)).statusCode).toBe(429);
  });

  it('rejects non-Iranian-mobile numbers', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: '02112345678' },
    });
    expect(r.statusCode).toBe(400);
  });
});

describe('refresh rotation & reuse detection', () => {
  it('rotates, and a reused token revokes the whole family', async () => {
    const s = await signIn();
    const r1 = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: s.refreshToken },
    });
    expect(r1.statusCode).toBe(200);
    const next = r1.json().refreshToken as string;
    expect(next).not.toBe(s.refreshToken);

    // attacker replays the old token
    const reuse = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: s.refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error).toBe('refresh_token_reused');

    // the legitimate newer token is now revoked too
    const after = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: next },
    });
    expect(after.statusCode).toBe(401);
    expect(after.json().error).toBe('invalid_refresh_token');
  });

  it('logout revokes the session', async () => {
    const s = await signIn();
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/auth/logout',
          payload: { refreshToken: s.refreshToken },
        })
      ).statusCode,
    ).toBe(204);
    const r = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: s.refreshToken },
    });
    expect(r.statusCode).toBe(401);
  });

  it('banned users are rejected immediately on access and refresh', async () => {
    const s = await signIn();
    await deps.prisma.user.update({ where: { id: s.user.id }, data: { status: 'banned' } });
    const me = await app.inject({ url: '/me', headers: bearer(s.accessToken) });
    expect(me.statusCode).toBe(403);
    expect(me.json().error).toBe('account_banned');
    const r = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: s.refreshToken },
    });
    expect(r.statusCode).toBe(403);
  });

  it('rejects missing/garbage access tokens', async () => {
    expect((await app.inject({ url: '/me' })).statusCode).toBe(401);
    expect((await app.inject({ url: '/me', headers: bearer('nope') })).statusCode).toBe(401);
  });
});

describe('profile', () => {
  it('updates name, weight and emergency contacts (normalised, deduped)', async () => {
    const s = await signIn();
    const r = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers: bearer(s.accessToken),
      payload: {
        displayName: 'سارا',
        weightKg: 68,
        emergencyContacts: [
          { name: 'مادر', phoneE164: '۰۹۱۲ ۱۱۱ ۲۲۳۳' },
          { name: 'تکراری', phoneE164: '+989121112233' },
          { name: 'برادر', phoneE164: '09359998877' },
        ],
      },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      displayName: 'سارا',
      weightKg: 68,
      emergencyContacts: [
        { name: 'مادر', phoneE164: '+989121112233' },
        { name: 'برادر', phoneE164: '+989359998877' },
      ],
    });
  });

  it('rejects out-of-range weight and too many contacts', async () => {
    const s = await signIn();
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: '/me',
          headers: bearer(s.accessToken),
          payload: { weightKg: 10 },
        })
      ).statusCode,
    ).toBe(400);
    const six = Array.from({ length: 6 }, (_, i) => ({
      name: `c${i}`,
      phoneE164: `0912000000${i}`,
    }));
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: '/me',
          headers: bearer(s.accessToken),
          payload: { emergencyContacts: six },
        })
      ).statusCode,
    ).toBe(400);
  });
});

describe('garage', () => {
  it('CRUD with luggage and tank override; other riders cannot touch it', async () => {
    const s = await signIn();
    const h = bearer(s.accessToken);
    expect((await app.inject({ url: '/me/motorcycles', headers: h })).json()).toEqual([]);

    const created = await app.inject({
      method: 'POST',
      url: '/me/motorcycles',
      headers: h,
      payload: { modelId, luggageKg: 25, tankOverrideL: 30 },
    });
    expect(created.statusCode).toBe(201);
    const bike = created.json();
    expect(bike).toMatchObject({
      luggageKg: 25,
      tankOverrideL: 30,
      tankL: 30,
      model: { tankL: 20 },
    });

    const cleared = await app.inject({
      method: 'PATCH',
      url: `/me/motorcycles/${bike.id}`,
      headers: h,
      payload: { tankOverrideL: null, nickname: 'سفید' },
    });
    expect(cleared.json()).toMatchObject({
      tankOverrideL: null,
      tankL: 20,
      nickname: 'سفید',
      luggageKg: 25,
    });

    const other = await signIn();
    const steal = await app.inject({
      method: 'PATCH',
      url: `/me/motorcycles/${bike.id}`,
      headers: bearer(other.accessToken),
      payload: { luggageKg: 0 },
    });
    expect(steal.statusCode).toBe(404);

    expect(
      (await app.inject({ method: 'DELETE', url: `/me/motorcycles/${bike.id}`, headers: h }))
        .statusCode,
    ).toBe(204);
    expect((await app.inject({ url: '/me/motorcycles', headers: h })).json()).toEqual([]);
  });

  it('rejects unknown model and invalid luggage', async () => {
    const s = await signIn();
    const h = bearer(s.accessToken);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/me/motorcycles',
          headers: h,
          payload: { modelId: '00000000-0000-4000-8000-000000000000' },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/me/motorcycles',
          headers: h,
          payload: { modelId, luggageKg: -1 },
        })
      ).statusCode,
    ).toBe(400);
  });
});

describe('admin catalog: RBAC + audit log', () => {
  const body = {
    make: 'ITMake',
    model: `Audit-${Date.now()}`,
    yearFrom: 2024,
    yearTo: null,
    category: 'adventure',
    tankL: 17,
    reserveFraction: 0.15,
    massKg: 190,
    massIncludesFuel: true,
    cdA: 0.6,
    crrAsphalt: 0.02,
    crrUnpaved: 0.045,
    etaEngine: 0.23,
    etaDrivetrain: 0.9,
    auxPowerW: 150,
    idleLph: 0.6,
    paramSource: 'estimate',
    specSource: 'integration test',
    notes: null,
  };

  it('riders and moderators cannot write the catalog', async () => {
    const rider = await asRole('rider');
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/admin/motorcycle-models',
          headers: bearer(rider.accessToken),
          payload: body,
        })
      ).statusCode,
    ).toBe(403);
    const mod = await asRole('moderator');
    const r = await app.inject({
      method: 'POST',
      url: '/admin/motorcycle-models',
      headers: bearer(mod.accessToken),
      payload: body,
    });
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toBe('insufficient_role');
  });

  it('editor create/update/delete each write an audit entry with before/after', async () => {
    const ed = await asRole('editor');
    const h = bearer(ed.accessToken);
    const created = await app.inject({
      method: 'POST',
      url: '/admin/motorcycle-models',
      headers: h,
      payload: body,
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().id as string;

    const upd = await app.inject({
      method: 'PATCH',
      url: `/admin/motorcycle-models/${id}`,
      headers: h,
      payload: { tankL: 18 },
    });
    expect(upd.json().tankL).toBe(18);

    expect(
      (await app.inject({ method: 'DELETE', url: `/admin/motorcycle-models/${id}`, headers: h }))
        .statusCode,
    ).toBe(204);

    const logs = await deps.prisma.auditLog.findMany({
      where: { entityId: id },
      orderBy: { at: 'asc' },
    });
    expect(logs.map((l) => l.action)).toEqual([
      'motorcycleModel.create',
      'motorcycleModel.update',
      'motorcycleModel.delete',
    ]);
    expect(logs.every((l) => l.actorId === ed.user.id)).toBe(true);
    expect((logs[1]!.before as { tankL: number }).tankL).toBe(17);
    expect((logs[1]!.after as { tankL: number }).tankL).toBe(18);
  });

  it('a failed mutation (model in use) writes no audit entry', async () => {
    const ed = await asRole('editor');
    const rider = await signIn();
    await app.inject({
      method: 'POST',
      url: '/me/motorcycles',
      headers: bearer(rider.accessToken),
      payload: { modelId },
    });
    const r = await app.inject({
      method: 'DELETE',
      url: `/admin/motorcycle-models/${modelId}`,
      headers: bearer(ed.accessToken),
    });
    expect(r.statusCode).toBe(409);
    expect(
      await deps.prisma.auditLog.count({
        where: { entityId: modelId, action: 'motorcycleModel.delete' },
      }),
    ).toBe(0);
  });

  it('a demotion takes effect on the next request (role read from DB)', async () => {
    const ed = await asRole('editor');
    await deps.prisma.user.update({ where: { id: ed.user.id }, data: { role: 'rider' } });
    const r = await app.inject({
      method: 'POST',
      url: '/admin/motorcycle-models',
      headers: bearer(ed.accessToken),
      payload: body,
    });
    expect(r.statusCode).toBe(403);
  });

  it('public catalog lists models without auth', async () => {
    const r = await app.inject({ url: '/motorcycle-models' });
    expect(r.statusCode).toBe(200);
    expect(r.json().some((m: { id: string }) => m.id === modelId)).toBe(true);
  });
});
