/** M6b: the numbers for staff. They count everybody, so this file runs on its own (vitest.config.ts). */
import { analyticsSchema } from '@ride/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { harness } from './test/harness';

type Headers = Record<string, string>;
let h: Awaited<ReturnType<typeof harness>>;
let moderator: Headers;
let routeId: string;

const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, by: Headers, body?: object) =>
  h.app.inject({ method, url, headers: by, ...(body && { payload: body }) });

beforeAll(async () => {
  h = await harness();
  moderator = await h.as('moderator');
  const r = await h.deps.prisma.route.create({
    data: { slug: `it-n-${randomUUID()}`, title: 'مسیر آزمون' },
  });
  routeId = r.id;
  await h.deps.prisma.$executeRaw`UPDATE "Route" SET geom =
    ST_GeomFromText('LINESTRING(49 37, 49.1 37.1)', 4326), status = 'published'
    WHERE id = ${routeId}::uuid`;
});
afterAll(async () => {
  await h.deps.prisma.route.deleteMany({ where: { id: routeId } });
  await h.close();
});

describe('analytics', () => {
  const read = async (by = moderator) => {
    const r = await call('GET', '/admin/analytics?days=30', by);
    expect(r.statusCode, r.body).toBe(200);
    return analyticsSchema.parse(r.json());
  };
  it('counts riders, rides, km, and route starts', async () => {
    const before = await read();
    const a = await h.as('rider');
    await call('GET', '/me', a);
    const id = randomUUID();
    const day = before.days.at(-1)!.day;
    const ride = { day, distanceM: 12_000, movingS: 900 };
    for (let i = 0; i < 2; i++)
      expect((await call('PUT', `/me/ride-totals/${id}`, a, ride)).statusCode).toBe(204);
    for (let i = 0; i < 2; i++) await call('POST', `/routes/${routeId}/start`, a);
    const after = await read();
    const [x, y] = [before.days.at(-1)!, after.days.at(-1)!];
    expect(after.days).toHaveLength(30);
    expect(y.activeRiders - x.activeRiders).toBe(1);
    expect(y.newRiders - x.newRiders).toBe(1);
    expect(y.rides - x.rides).toBe(1);
    expect(y.km - x.km).toBeCloseTo(12);
    expect(after.sharingRiders - before.sharingRiders).toBe(1);
    const starts = (n: typeof after) => n.routes.find((r) => r.id === routeId)?.starts ?? 0;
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
