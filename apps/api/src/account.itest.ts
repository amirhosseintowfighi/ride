/** Account deletion, in the app and on the web page, against real PostGIS + Redis + storage. */
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DELETE_FILES_JOB } from './account/delete';
import { jobHandlers } from './jobs/handlers';
import { drain } from './jobs/queue';
import { harness } from './test/harness';

type H = Awaited<ReturnType<typeof harness>>;
type Headers = Record<string, string>;
let h: H;
let superadmin: Headers;
let moderator: Headers;
let placeId: string;

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  by?: Headers,
  body?: object,
) => h.app.inject({ method, url, ...(by && { headers: by }), ...(body && { payload: body }) });
const upload = (url: string, by: Headers, file: Buffer) => {
  const b = 'xxrideitxx';
  return h.app.inject({
    method: 'PUT',
    url,
    headers: { ...by, 'content-type': `multipart/form-data; boundary=${b}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${b}\r\nContent-Disposition: form-data; name="file"; filename="f"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ),
      file,
      Buffer.from(`\r\n--${b}--\r\n`),
    ]),
  });
};
const M4A = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4A '), Buffer.alloc(99)]);

/** a rider who has used everything that leaves data on the server */
async function busyRider() {
  const s = await h.signIn();
  const by = { authorization: `Bearer ${s.accessToken}` };
  const { prisma } = h.deps;
  const userId = s.user.id;
  const name = `رایدر ${randomUUID().slice(0, 13)}`;
  const { phoneE164 } = await prisma.user.update({
    where: { id: userId },
    data: {
      displayName: name,
      weightKg: 80,
      emergencyContacts: [{ name: 'همراه', phoneE164: '+989120000000' }],
    },
  });
  const model = await prisma.motorcycleModel.findFirstOrThrow({
    where: { make: 'BMW', model: 'R 1250 GS' }, // a seeded one: other test files delete theirs
  });
  await prisma.userMotorcycle.create({
    data: {
      userId,
      modelId: model.id,
      fuelLogs: { create: { liters: 5, odometerKm: 100, fullTank: true, at: new Date() } },
    },
  });
  const slug = randomUUID();
  await prisma.plannedTrip.create({
    data: { id: randomUUID(), userId, title: 'سفر', waypoints: [], options: {}, shareSlug: slug },
  });
  await prisma.rideTotal.create({
    data: { id: randomUUID(), userId, day: new Date(), distanceM: 1, movingS: 1 },
  });

  const review = await call('PUT', `/places/${placeId}/review`, by, { stars: 4, text: 'خوب' });
  expect(review.statusCode, review.body).toBe(200);
  const jpeg = await sharp({ create: { width: 40, height: 30, channels: 3, background: 'red' } })
    .jpeg()
    .toBuffer();
  const photo = await upload(`/places/${placeId}/review/photo`, by, jpeg);
  expect(photo.statusCode, photo.body).toBe(200);
  const { version } = (await call('GET', `/admin/reviews?moderation=pending`, moderator))
    .json()
    .items.find((r: { id: string }) => r.id === review.json().id);
  const approved = await call(
    'POST',
    `/admin/reviews/places/${review.json().id}/moderation`,
    moderator,
    { decision: 'approved', version },
  );
  expect(approved.statusCode, approved.body).toBe(200);

  const hazardId = randomUUID();
  const at = { lat: 30 + Math.random(), lon: 57 + Math.random() };
  const hazard = await call('POST', '/hazards', by, {
    id: hazardId,
    type: 'oil',
    ...at,
    reportedAt: new Date().toISOString(),
  });
  expect(hazard.statusCode, hazard.body).toBe(201);
  expect((await upload(`/hazards/${hazardId}/audio`, by, M4A)).statusCode).toBe(200);
  const heard = await call('POST', `/admin/hazards/${hazardId}/moderation`, moderator, {
    decision: 'approved',
    hasAudio: true,
  });
  expect(heard.statusCode, heard.body).toBe(200);

  const { photoKey } = await prisma.placeReview.findUniqueOrThrow({
    where: { id: review.json().id },
  });
  const { audioKey } = await prisma.hazardReport.findUniqueOrThrow({ where: { id: hazardId } });
  return { ...s, by, userId, name, phoneE164, slug, files: [photoKey!, audioKey!] };
}

/** big tables of map data, which no request writes to */
const MAP_DATA = ['RoadSegment', 'Settlement', 'Province', 'spatial_ref_sys'];
/** every row of every table that still has one of these texts in it, so a new table can't be forgotten */
async function traces(...needles: string[]) {
  const tables = await h.deps.prisma.$queryRaw<{ name: string }[]>`
    SELECT table_name::text AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`;
  const found: { table: string; row: string }[] = [];
  for (const { name } of tables.filter((t) => !MAP_DATA.includes(t.name)))
    for (const needle of needles)
      found.push(
        ...(
          await h.deps.prisma.$queryRawUnsafe<{ row: string }[]>(
            `SELECT to_jsonb(t)::text AS row FROM "${name}" t WHERE to_jsonb(t)::text LIKE $1`,
            `%${needle}%`,
          )
        ).map((r) => ({ table: name, row: r.row })),
      );
  return found;
}
const exist = (keys: string[]) => Promise.all(keys.map((k) => h.deps.providers.storage.exists(k)));
/** only this kind: the other test files have their own storage and wait for their own jobs */
const runJobs = () =>
  drain(h.deps.prisma, { [DELETE_FILES_JOB]: jobHandlers(h.deps)[DELETE_FILES_JOB]! });

const page = (url: string, form: Record<string, string>, headers: Headers = {}) =>
  h.app.inject({
    method: 'POST',
    url,
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    payload: new URLSearchParams(form).toString(),
    remoteAddress: `10.9.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
  });
const lastCode = async (phone: string) =>
  (await h.app.inject({ url: `/dev/otp?phone=${encodeURIComponent(phone)}` })).json()
    .code as string;
/** the minute between two codes for one number */
const skipCooldown = (phone: string) => h.deps.limiter.reset(`otp:req:phone:cd:${phone}`);

beforeAll(async () => {
  h = await harness();
  superadmin = await h.as('superadmin');
  moderator = await h.as('moderator');
  // its own: any other could belong to a test file that deletes it meanwhile
  placeId = randomUUID();
  await h.deps.prisma
    .$executeRaw`INSERT INTO "Place" (id, "categoryKey", name, point, source, "updatedAt") VALUES (${placeId}::uuid, 'fuel', 'پمپ حذف حساب', ST_SetSRID(ST_MakePoint(50, 37), 4326), 'admin', now())`;
});
afterAll(async () => {
  await h.deps.prisma.place.delete({ where: { id: placeId } });
  await h.close();
});

describe('DELETE /me', () => {
  it('leaves nothing of the rider: rows, files, copies in the audit log, sessions', async () => {
    const r = await busyRider();
    expect(await exist(r.files)).toEqual([true, true]);
    expect((await traces(r.userId)).length).toBeGreaterThan(5);

    const gone = await call('DELETE', '/me', r.by);
    expect(gone.statusCode, gone.body).toBe(204);
    await runJobs();

    expect(await exist(r.files)).toEqual([false, false]);
    const left = await traces(r.userId, r.phoneE164, r.name);
    // that it happened, and when; the id leads nowhere any more
    expect(left.map((t) => t.table)).toEqual(['AuditLog']);
    expect(JSON.parse(left[0]!.row)).toMatchObject({
      action: 'account.delete',
      entityId: r.userId,
      actorId: null,
      before: null,
      after: null,
      ip: null,
    });

    expect((await call('GET', '/me', r.by)).statusCode).toBe(401);
    const refresh = await call('POST', '/auth/refresh', undefined, {
      refreshToken: r.refreshToken,
    });
    expect(refresh.statusCode).toBe(401);
    expect((await call('GET', `/t/${r.slug}`)).statusCode).toBe(404);
  });

  it('the same number can sign up again, as a new account', async () => {
    const r = await busyRider();
    await call('DELETE', '/me', r.by);
    await skipCooldown(r.phoneE164);
    const again = await h.signIn(r.phoneE164);
    expect(again.user).toMatchObject({ displayName: null, weightKg: null });
    expect(again.user.id).not.toBe(r.userId);
  });

  it('touches nobody else', async () => {
    const [a, b] = [await busyRider(), await h.signIn()];
    const other = { authorization: `Bearer ${b.accessToken}` };
    await call('PUT', `/places/${placeId}/review`, other, { stars: 2, text: null });
    await call('DELETE', '/me', a.by);
    expect((await call('GET', '/me', other)).statusCode).toBe(200);
    expect((await call('GET', `/places/${placeId}/review`, other)).json()).toMatchObject({
      stars: 2,
    });
  });

  it('a member of staff has to give up the role first, so the audit log keeps its names', async () => {
    const r = await call('DELETE', '/me', moderator);
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('staff_account');
    expect((await call('GET', '/me', moderator)).statusCode).toBe(200);
  });

  it('needs a session', async () => {
    expect((await call('DELETE', '/me')).statusCode).toBe(401);
  });
});

describe('the web page', () => {
  it('says what goes and what stays, and can be framed by nobody', async () => {
    const r = await call('GET', '/account/delete');
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('text/html');
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.body).toContain('رکاب');
  });

  it('deletes with a code from the phone, typed in Persian digits', async () => {
    const r = await busyRider();
    await skipCooldown(r.phoneE164);
    const local = `0${r.phoneE164.slice(3)}`;
    const asked = await page('/account/delete/code', { phone: local });
    expect(asked.statusCode, asked.body).toBe(200);
    expect(asked.body).toContain('name="code"');
    const code = await lastCode(r.phoneE164);

    const wrong = await page('/account/delete', {
      phone: local,
      code: code === '111111' ? '222222' : '111111',
    });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.body).toContain('کد درست نیست');
    expect(wrong.body).toContain('name="code"');
    expect(await h.deps.prisma.user.count({ where: { id: r.userId } })).toBe(1);

    const persian = code.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!);
    const done = await page('/account/delete', { phone: local, code: persian });
    expect(done.statusCode, done.body).toBe(200);
    expect(done.body).toContain('پاک شد');
    await runJobs();
    expect(await exist(r.files)).toEqual([false, false]);
    expect((await traces(r.userId, r.phoneE164)).map((t) => t.table)).toEqual(['AuditLog']);
  });

  it('a blocked rider loses the data but not the block', async () => {
    const r = await busyRider();
    const ban = await call('POST', `/admin/users/${r.userId}/status`, superadmin, {
      status: 'banned',
      reason: 'گزارش ساختگی',
    });
    expect(ban.statusCode, ban.body).toBe(200);
    await skipCooldown(r.phoneE164);
    await page('/account/delete/code', { phone: r.phoneE164 });
    const done = await page('/account/delete', {
      phone: r.phoneE164,
      code: await lastCode(r.phoneE164),
    });
    expect(done.statusCode, done.body).toBe(200);
    expect(done.body).toContain('مسدود');
    await runJobs();
    expect(await exist(r.files)).toEqual([false, false]);

    const left = await traces(r.userId, r.name);
    expect(left.map((t) => t.table).sort()).toEqual(['AuditLog', 'AuditLog', 'User']);
    expect(left.filter((t) => t.table === 'AuditLog').map((t) => JSON.parse(t.row).before)).toEqual(
      [null, null],
    );
    expect(await h.deps.prisma.user.findUniqueOrThrow({ where: { id: r.userId } })).toMatchObject({
      status: 'banned',
      displayName: null,
      weightKg: null,
      emergencyContacts: [],
    });
    await skipCooldown(r.phoneE164);
    await expect(h.signIn(r.phoneE164)).rejects.toThrow(); // still 403
  });

  it('answers a number without an account the same way until the code is right', async () => {
    const s = await h.signIn();
    const { phoneE164: phone } = await h.deps.prisma.user.delete({ where: { id: s.user.id } });
    await skipCooldown(phone);
    const asked = await page('/account/delete/code', { phone });
    expect(asked.statusCode).toBe(200);
    expect(asked.body).toContain('name="code"');
    const done = await page('/account/delete', { phone, code: await lastCode(phone) });
    expect(done.statusCode).toBe(200);
    expect(done.body).toContain('حسابی با این شماره نیست');
    expect(await h.deps.prisma.user.count({ where: { phoneE164: phone } })).toBe(0);
  });

  it('refuses nonsense, and a form on somebody else’s site', async () => {
    const bad = await page('/account/delete/code', { phone: '"><script>1' });
    expect(bad.statusCode).toBe(400);
    expect(bad.body).not.toContain('<script');
    expect(bad.body).toContain('شماره');
    const cross = await page(
      '/account/delete/code',
      { phone: '09120000000' },
      { 'sec-fetch-site': 'cross-site' },
    );
    expect(cross.statusCode).toBe(403);
  });
});

describe('a file that arrives after the account is gone', () => {
  it('is not kept', async () => {
    const r = await busyRider();
    const { storage } = h.deps.providers;
    const put = storage.put.bind(storage);
    const stored: string[] = [];
    // the account goes while the picture is being written
    storage.put = async (key, body, type) => {
      await put(key, body, type);
      stored.push(key);
      if (stored.length === 1) await h.deps.prisma.user.delete({ where: { id: r.userId } });
    };
    try {
      const jpeg = await sharp({ create: { width: 9, height: 9, channels: 3, background: 'red' } })
        .jpeg()
        .toBuffer();
      const up = await upload(`/places/${placeId}/review/photo`, r.by, jpeg);
      expect(up.statusCode).toBe(404);
    } finally {
      storage.put = put;
    }
    expect(stored).toHaveLength(1);
    expect(await exist(stored)).toEqual([false]);
  });
});
