/** M6b: hazards, user status, audit viewer, premium stub and analytics, against real PostGIS + Redis. */
import { analyticsSchema } from '@ride/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { harness } from './test/harness';

type H = Awaited<ReturnType<typeof harness>>;
type Headers = Record<string, string>;
let h: H;
let superadmin: Headers;
let moderator: Headers;
const routes: string[] = [];
// open desert and a random spot, so runs don't meet each other's hazards
const base = { lat: 31 + Math.random(), lon: 55 + Math.random() };
let row = 0;
/** a new spot, 5 km from the last one */
const spot = () => ({ lat: base.lat + 0.045 * row++, lon: base.lon });

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  headers?: Headers,
  payload?: object,
) => h.app.inject({ method, url, ...(headers && { headers }), ...(payload && { payload }) });
const near = (p: { lat: number; lon: number }, by: Headers) =>
  call(
    'GET',
    `/hazards?bbox=${p.lon - 0.01},${p.lat - 0.01},${p.lon + 0.01},${p.lat + 0.01}`,
    by,
  ).then((r) => r.json());
const report = (by: Headers, p: { lat: number; lon: number }, over: object = {}) =>
  call('POST', '/hazards', by, {
    id: randomUUID(),
    type: 'oil',
    ...p,
    reportedAt: new Date().toISOString(),
    ...over,
  });
const M4A = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from('ftypM4A \0\0\0\0M4A mp42'),
  Buffer.alloc(400, 7),
]);
function voice(id: string, by: Headers, body = M4A) {
  const b = 'xxrideitxx';
  return h.app.inject({
    method: 'PUT',
    url: `/hazards/${id}/audio`,
    headers: { ...by, 'content-type': `multipart/form-data; boundary=${b}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.m4a"\r\nContent-Type: audio/mp4\r\n\r\n`,
      ),
      body,
      Buffer.from(`\r\n--${b}--\r\n`),
    ]),
  });
}

beforeAll(async () => {
  h = await harness({ PREMIUM_MONTHLY_RIAL: '0' });
  superadmin = await h.as('superadmin');
  moderator = await h.as('moderator');
});
afterAll(async () => {
  await h.deps.prisma.route.deleteMany({ where: { id: { in: routes } } });
  await h.close();
});

describe('hazards', () => {
  it('is on the map at once, for others too, without a name', async () => {
    const [a, b] = [await h.as('rider'), await h.as('rider')];
    const p = spot();
    const r = await report(a, p);
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json()).toMatchObject({ type: 'oil', mine: true, confirms: 0, audioUrl: null });
    const [seen] = await near(p, b);
    expect(seen).toMatchObject({ id: r.json().id, mine: false, myVote: null });
    expect(JSON.stringify(seen)).not.toContain('reporter');
  });

  it('sent twice (bad network) it is one hazard', async () => {
    const a = await h.as('rider');
    const p = spot();
    const id = randomUUID();
    expect((await report(a, p, { id })).statusCode).toBe(201);
    expect((await report(a, p, { id })).json().id).toBe(id);
    expect(await near(p, a)).toHaveLength(1);
  });

  it('the same hazard reported by a second rider is a confirmation', async () => {
    const [a, b] = [await h.as('rider'), await h.as('rider')];
    const p = spot();
    const first = (await report(a, p)).json();
    const second = await report(b, { ...p, lat: p.lat + 0.0005 });
    expect(second.json()).toMatchObject({ id: first.id, confirms: 1, myVote: 1, mine: false });
    expect(await near(p, a)).toHaveLength(1);
  });

  it('a report made offline counts from the moment it was made', async () => {
    const a = await h.as('rider');
    const p = spot();
    const old = new Date(Date.now() - 3 * 3_600_000).toISOString();
    expect((await report(a, p, { type: 'animals', reportedAt: old })).statusCode).toBe(201);
    expect(await near(p, a)).toEqual([]);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const r = (await report(a, p, { type: 'gravel', reportedAt: future })).json();
    expect(Date.parse(r.reportedAt)).toBeLessThanOrEqual(Date.now());
  });

  it('two riders nearby who say it is gone remove it; far away or on your own you cannot', async () => {
    const [a, b, c] = [await h.as('rider'), await h.as('rider'), await h.as('rider')];
    const p = spot();
    const { id } = (await report(a, p)).json();
    const vote = (by: Headers, v: 1 | -1, at = p) =>
      call('PUT', `/hazards/${id}/vote`, by, { vote: v, ...at });
    expect((await vote(b, -1, { ...p, lat: p.lat + 0.1 })).json().error).toBe('too_far');
    expect((await vote(a, 1)).json().error).toBe('own_hazard');
    expect((await vote(b, -1)).json()).toMatchObject({ denies: 1, myVote: -1 });
    expect((await vote(b, -1)).json()).toMatchObject({ denies: 1 });
    expect(await near(p, c)).toHaveLength(1);
    expect((await vote(c, -1)).statusCode).toBe(200);
    expect(await near(p, a)).toEqual([]);
    expect((await vote(b, 1)).json().error).toBe('hazard_gone');
  });

  it('the reporter can take it back, nobody else', async () => {
    const [a, b] = [await h.as('rider'), await h.as('rider')];
    const p = spot();
    const { id } = (await report(a, p)).json();
    expect((await call('DELETE', `/hazards/${id}`, b)).statusCode).toBe(404);
    expect((await call('DELETE', `/hazards/${id}`, a)).statusCode).toBe(204);
    expect(await near(p, a)).toEqual([]);
  });

  it('checkpoints are refused while the flag is off', async () => {
    const r = await report(await h.as('rider'), spot(), { type: 'checkpoint' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toBe('hazard_type_disabled');
  });

  it('a voice note is heard by others only after a moderator heard it', async () => {
    const [a, b] = [await h.as('rider'), await h.as('rider')];
    const p = spot();
    const { id } = (await report(a, p)).json();
    expect((await voice(id, b)).statusCode).toBe(404);
    expect((await voice(id, a, Buffer.from('not a sound'))).statusCode).toBe(415);
    // the moderator decided on the page without the voice note
    expect((await voice(id, a)).statusCode).toBe(200);
    const decide = (hasAudio: boolean, decision = 'approved') =>
      call('POST', `/admin/hazards/${id}/moderation`, moderator, { decision, hasAudio });
    expect((await decide(false)).json().error).toBe('hazard_changed');
    expect((await near(p, b))[0].audioUrl).toBeNull();
    expect((await call('GET', `/media/hazards/${id}`)).statusCode).toBe(404);
    const listen = await call('GET', `/admin/media/hazards/${id}`, moderator);
    expect(listen.rawPayload.equals(M4A)).toBe(true);
    expect((await decide(true)).statusCode).toBe(200);
    const [seen] = await near(p, b);
    const heard = await call('GET', seen.audioUrl);
    expect(heard.statusCode).toBe(200);
    expect(heard.headers['content-type']).toBe('audio/mp4');
    expect((await decide(true, 'rejected')).statusCode).toBe(200);
    expect(await near(p, b)).toEqual([]);
    expect((await call('GET', seen.audioUrl)).statusCode).toBe(404);
  });

  it('the queue is for moderators', async () => {
    const editor = await h.as('editor');
    const a = await h.as('rider');
    const { id } = (await report(a, spot())).json();
    expect((await call('GET', '/admin/hazards', a)).statusCode).toBe(403);
    const list = await call('GET', '/admin/hazards?state=waiting', moderator);
    expect(list.statusCode, list.body).toBe(200);
    expect(
      (
        await call('POST', `/admin/hazards/${id}/moderation`, editor, {
          decision: 'approved',
          hasAudio: false,
        })
      ).statusCode,
    ).toBe(403);
  });
});

describe('users and the audit log', () => {
  it('a banned rider is out at once, their hazards leave the map, and it can be undone', async () => {
    const s = await h.signIn();
    const by = { authorization: `Bearer ${s.accessToken}` };
    const p = spot();
    await report(by, p);
    const set = (payload: object, as = superadmin) =>
      call('POST', `/admin/users/${s.user.id}/status`, as, payload);
    expect((await set({ status: 'banned', reason: 'گزارش دروغ' }, moderator)).statusCode).toBe(403);
    expect((await set({ status: 'banned' })).statusCode).toBe(400);
    const r = await set({ status: 'banned', reason: 'گزارش دروغ' });
    expect(r.json()).toMatchObject({ status: 'banned', statusReason: 'گزارش دروغ', hazards: 1 });
    expect((await call('GET', '/me', by)).json().error).toBe('account_banned');
    const refresh = { refreshToken: s.refreshToken };
    expect((await call('POST', '/auth/refresh', undefined, refresh)).statusCode).toBeGreaterThan(
      400,
    );
    expect(await near(p, superadmin)).toEqual([]);
    expect((await set({ status: 'active' })).json()).toMatchObject({ statusReason: null });
    expect((await call('GET', '/me', by)).statusCode).toBe(200);
  });

  it('nobody locks themselves or another superadmin out', async () => {
    const other = await h.signIn();
    await h.deps.prisma.user.update({
      where: { id: other.user.id },
      data: { role: 'superadmin' },
    });
    const body = { status: 'suspended', reason: 'آزمایش' };
    const r = await call('POST', `/admin/users/${other.user.id}/status`, superadmin, body);
    expect(r.json().error).toBe('superadmin_protected');
  });

  it('finds a rider by phone, and only a superadmin may look', async () => {
    const s = await h.signIn();
    const { phoneE164 } = await h.deps.prisma.user.findUniqueOrThrow({
      where: { id: s.user.id },
    });
    const q = encodeURIComponent(phoneE164.replace('+98', '0'));
    const r = await call('GET', `/admin/users?q=${q}`, superadmin);
    expect(r.json().items.map((u: { id: string }) => u.id)).toEqual([s.user.id]);
    expect((await call('GET', '/admin/users', moderator)).statusCode).toBe(403);
    expect((await call('GET', '/admin/audit', moderator)).statusCode).toBe(403);
  });

  it('shows who did what, newest first', async () => {
    const s = await h.signIn();
    for (const status of ['suspended', 'active'])
      await call('POST', `/admin/users/${s.user.id}/status`, superadmin, {
        status,
        ...(status === 'suspended' && { reason: 'آزمایش' }),
      });
    const r = await call('GET', `/admin/audit?entityId=${s.user.id}`, superadmin);
    expect(r.json().items).toMatchObject([
      { action: 'user.status', before: { status: 'suspended' }, after: { status: 'active' } },
      { action: 'user.status', after: { status: 'suspended', statusReason: 'آزمایش' } },
    ]);
    expect(r.body).not.toContain('+98');
  });
});

describe('premium with the stub provider', () => {
  async function premiumRoute() {
    const r = await h.deps.prisma.route.create({
      data: { slug: `it-p-${randomUUID()}`, title: 'مسیر ویژه‌ی آزمون', premium: true },
    });
    routes.push(r.id);
    await h.deps.prisma.$executeRaw`UPDATE "Route" SET geom =
      ST_GeomFromText('LINESTRING(49 37, 49.1 37.1)', 4326), status = 'published'
      WHERE id = ${r.id}::uuid`;
    return r.id;
  }
  it('a premium route shows everything but its line until the rider has premium', async () => {
    const id = await premiumRoute();
    const a = await h.as('rider');
    for (const by of [undefined, a])
      expect((await call('GET', `/routes/${id}`, by)).json()).toMatchObject({
        locked: true,
        line: [],
        title: 'مسیر ویژه‌ی آزمون',
      });
    expect((await call('GET', '/me/subscription', a)).json()).toEqual({
      active: false,
      until: null,
      offer: { plan: 'monthly', amountRial: 0, test: true },
    });
    expect((await call('POST', `/routes/${id}/start`, a)).statusCode).toBe(403);
    const { ref } = (await call('POST', '/me/subscription/checkout', a)).json();
    const other = await h.as('rider');
    expect((await call('POST', `/me/subscription/checkout/${ref}/verify`, other)).statusCode).toBe(
      404,
    );
    const paid = await call('POST', `/me/subscription/checkout/${ref}/verify`, a);
    expect(paid.json()).toMatchObject({ active: true });
    // asked twice (a retry) it is still one month
    const again = await call('POST', `/me/subscription/checkout/${ref}/verify`, a);
    expect(again.json().until).toBe(paid.json().until);
    const open = (await call('GET', `/routes/${id}`, a)).json();
    expect(open.locked).toBe(false);
    expect(open.line).toHaveLength(2);
    expect((await call('POST', `/routes/${id}/start`, a)).statusCode).toBe(204);
  });

  it('with payments switched off nothing is offered', async () => {
    const off = await harness({ MOCK_PAYMENT_MODE: 'fail' });
    try {
      const a = await off.as('rider');
      const s = await off.app.inject({ url: '/me/subscription', headers: a });
      expect(s.json().offer).toBeNull();
      const r = await off.app.inject({
        method: 'POST',
        url: '/me/subscription/checkout',
        headers: a,
      });
      expect(r.json().error).toBe('payments_disabled');
    } finally {
      await off.close();
    }
  });
});

describe('analytics', () => {
  const read = async (by = moderator) => {
    const r = await call('GET', '/admin/analytics?days=30', by);
    expect(r.statusCode, r.body).toBe(200);
    return analyticsSchema.parse(r.json());
  };
  it('counts riders, rides, km, route starts and the funnel', async () => {
    const route = await h.deps.prisma.route.findFirst({ where: { id: { in: routes } } });
    const before = await read();
    const a = await h.as('rider');
    await call('GET', '/me', a);
    const id = randomUUID();
    const day = before.days.at(-1)!.day;
    const ride = { day, distanceM: 12_000, movingS: 900 };
    for (let i = 0; i < 2; i++)
      expect((await call('PUT', `/me/ride-totals/${id}`, a, ride)).statusCode).toBe(204);
    await call('POST', '/me/subscription/offer-seen', a);
    const { ref } = (await call('POST', '/me/subscription/checkout', a)).json();
    await call('POST', `/me/subscription/checkout/${ref}/verify`, a);
    for (let i = 0; i < 2; i++) await call('POST', `/routes/${route!.id}/start`, a);
    const after = await read();
    const [x, y] = [before.days.at(-1)!, after.days.at(-1)!];
    expect(after.days).toHaveLength(30);
    expect(y.activeRiders - x.activeRiders).toBe(1);
    expect(y.newRiders - x.newRiders).toBe(1);
    expect(y.rides - x.rides).toBe(1);
    expect(y.km - x.km).toBeCloseTo(12);
    expect(after.sharingRiders - before.sharingRiders).toBe(1);
    expect(after.funnel.offered - before.funnel.offered).toBe(1);
    expect(after.funnel.checkout - before.funnel.checkout).toBe(1);
    expect(after.funnel.paid - before.funnel.paid).toBe(1);
    const starts = (n: typeof after) => n.routes.find((r) => r.id === route!.id)?.starts ?? 0;
    expect(starts(after) - starts(before)).toBe(1);

    // a rider who changes their mind takes their numbers with them
    expect((await call('DELETE', '/me/ride-totals', a)).statusCode).toBe(204);
    expect((await read()).days.at(-1)!.rides).toBe(x.rides);
  });
  it('staff are not riders', async () => {
    const before = (await read()).activeRiders;
    await call('GET', '/me', await h.as('editor'));
    expect((await read()).activeRiders).toBe(before);
  });
});
