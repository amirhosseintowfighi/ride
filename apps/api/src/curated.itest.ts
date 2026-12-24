/** M6a: curated routes, their photos, and reviews with moderation, against real PostGIS + Redis. */
import { reviewListSchema, curatedRouteSchema } from '@ride/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { harness } from './test/harness';
import { seedRoutes } from './seed/seedRoutes';

type H = Awaited<ReturnType<typeof harness>>;
type Headers = Record<string, string>;
let h: H;
let editor: Headers;
let moderator: Headers;
let rider: Headers;
const routes: string[] = [];
const places: string[] = [];
const run = Date.now().toString(36);
// a short piece in the hills above Masuleh; only a shape for these tests
const LINE = [
  [48.98, 37.15],
  [48.99, 37.155],
  [49.0, 37.153],
  [49.02, 37.16],
];

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  headers?: Headers,
  payload?: object,
) => h.app.inject({ method, url, ...(headers && { headers }), ...(payload && { payload }) });

async function newRoute(extra: object = {}) {
  const r = await call('POST', '/admin/routes', editor, {
    slug: `it-${run}-${routes.length}`,
    title: 'مسیر آزمایشی',
    ...extra,
  });
  expect(r.statusCode, r.body).toBe(201);
  routes.push(r.json().id);
  return r.json();
}
const publish = (id: string, status = 'published') =>
  call('POST', `/admin/routes/${id}/status`, editor, { status });

const photo = () =>
  sharp({ create: { width: 1600, height: 900, channels: 3, background: '#a43' } })
    .jpeg()
    .toBuffer();
function upload(url: string, headers: Headers, file: Buffer, method: 'POST' | 'PUT' = 'POST') {
  const b = 'xxrideitxx';
  return h.app.inject({
    method,
    url,
    headers: { ...headers, 'content-type': `multipart/form-data; boundary=${b}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      file,
      Buffer.from(`\r\n--${b}--\r\n`),
    ]),
  });
}

beforeAll(async () => {
  h = await harness();
  [editor, moderator, rider] = await Promise.all([
    h.as('editor'),
    h.as('moderator'),
    h.as('rider'),
  ]);
});
afterAll(async () => {
  await h.deps.prisma.route.deleteMany({ where: { id: { in: routes } } });
  await h.deps.prisma.place.deleteMany({ where: { id: { in: places } } });
  await h.close();
});

describe('curated routes', () => {
  it('a draft is invisible; publishing needs a line; then riders see it with real numbers', async () => {
    const r = await newRoute({ tags: ['mountain'], summary: 'برای آزمایش' });
    expect(r).toMatchObject({ status: 'draft', source: 'admin', distanceM: null, line: [] });
    expect((await publish(r.id)).json()).toMatchObject({ error: 'route_needs_line' });
    expect((await call('GET', `/routes/${r.id}`)).statusCode).toBe(404);

    const saved = await call('PATCH', `/admin/routes/${r.id}`, editor, { line: LINE });
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json().distanceM).toBeGreaterThan(3500);
    expect(saved.json().distanceM).toBeLessThan(4200);
    // the height provider here is the mock: its numbers must never end up on a route
    expect(saved.json()).toMatchObject({ elevGainM: null, maxAltitudeM: null });
    expect(saved.json().difficultyAuto).toBeGreaterThanOrEqual(1);
    expect(
      saved.json().difficultyBreakdown.find((f: { key: string }) => f.key === 'elevation').sub,
    ).toBeNull();

    expect((await call('GET', '/routes')).body).not.toContain(r.id);
    expect((await publish(r.id)).statusCode).toBe(200);
    const pub = await call('GET', `/routes/${r.id}`);
    expect(pub.statusCode, pub.body).toBe(200);
    expect(curatedRouteSchema.parse(pub.json()).line).toHaveLength(LINE.length);
    expect(pub.json()).not.toHaveProperty('status');
    const list = (await call('GET', '/routes')).json() as { id: string; rating: unknown }[];
    expect(list.find((x) => x.id === r.id)).toMatchObject({ rating: null, coverUrl: null });

    expect((await publish(r.id, 'archived')).statusCode).toBe(200);
    expect((await call('GET', `/routes/${r.id}`)).statusCode).toBe(404);
    const audit = await h.deps.prisma.auditLog.findMany({
      where: { entityId: r.id },
      orderBy: { id: 'asc' },
    });
    expect(audit.map((a) => a.action)).toEqual([
      'route.create',
      'route.update',
      'route.status',
      'route.status',
    ]);
  });

  it('a hand-set difficulty is kept next to the computed one', async () => {
    const r = await newRoute({ line: LINE, difficultyOverride: 8.5 });
    expect(r.difficultyOverride).toBe(8.5);
    expect(r.difficultyAuto).not.toBe(8.5);
  });

  it('a route on آزادراه cannot be published', async () => {
    const r = await newRoute({ line: LINE });
    const real = h.deps.providers.roadAttributes;
    h.deps.providers.roadAttributes = {
      ...real,
      name: real.name,
      regions: () => real.regions(),
      attributesAlong: async (points) => [
        {
          fromIndex: 0,
          toIndex: points.length - 1,
          highway: 'motorway',
          surface: 'paved',
          motorcycleBanned: true,
        },
      ],
    } as typeof real;
    try {
      expect((await publish(r.id)).json()).toMatchObject({ error: 'route_uses_motorway' });
    } finally {
      h.deps.providers.roadAttributes = real;
    }
  });

  it('only editors write routes; swapped coordinates and taken slugs are refused', async () => {
    const r = await newRoute();
    const body = { slug: `it-${run}-x`, title: 'مسیر' };
    expect((await call('POST', '/admin/routes', moderator, body)).statusCode).toBe(403);
    expect((await call('POST', '/admin/routes', rider, body)).statusCode).toBe(403);
    expect(
      (await call('POST', '/admin/routes', editor, { ...body, slug: r.slug })).statusCode,
    ).toBe(409);
    const swapped = LINE.map(([a, b]) => [b, a]);
    expect(
      (await call('PATCH', `/admin/routes/${r.id}`, editor, { line: swapped })).statusCode,
    ).toBe(400);
  });

  it('photos: uploaded, shown to riders in two sizes once the route is public, deleted with files', async () => {
    const r = await newRoute({ line: LINE });
    const up = await upload(`/admin/routes/${r.id}/photos`, editor, await photo());
    expect(up.statusCode, up.body).toBe(201);
    const url = up.json().photos[0].thumbUrl as string;
    expect((await call('GET', url)).statusCode).toBe(404); // still a draft
    await publish(r.id);
    const img = await call('GET', url);
    expect(img.statusCode).toBe(200);
    expect((await sharp(img.rawPayload).metadata()).width).toBe(320);
    const list = (await call('GET', '/routes')).json() as { id: string; coverUrl: string }[];
    expect(list.find((x) => x.id === r.id)?.coverUrl).toBe(url);
    const del = await call('DELETE', `/admin/route-photos/${up.json().photos[0].id}`, editor);
    expect(del.statusCode).toBe(200);
    expect(del.json().photos).toEqual([]);
    expect((await call('GET', url)).statusCode).toBe(404);
  });
});

describe('reviews', () => {
  let routeId: string;
  let placeId: string;
  beforeAll(async () => {
    routeId = (await newRoute({ line: LINE })).id;
    await publish(routeId);
    const p = await call('POST', '/admin/places', editor, {
      categoryKey: 'fuel',
      name: `جایگاه ${run}`,
      lat: 37.15,
      lon: 48.98,
    });
    placeId = p.json().id;
    places.push(placeId);
  });
  const queue = async (moderation = 'pending') => {
    const r = await call('GET', `/admin/reviews?moderation=${moderation}`, moderator);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().items as { id: string; version: string; kind: string; subjectName: string }[];
  };
  const decide = async (kind: string, id: string, body: object, who = moderator) =>
    call('POST', `/admin/reviews/${kind}/${id}/moderation`, who, body);

  it.each(['routes', 'places'] as const)(
    '%s: a rating counts only after approval, and an edit waits again',
    async (kind) => {
      const id = kind === 'routes' ? routeId : placeId;
      const url = `/${kind}/${id}`;
      expect((await call('PUT', `${url}/review`, undefined, { stars: 5 })).statusCode).toBe(401);
      expect((await call('PUT', `${url}/review`, rider, { stars: 6 })).statusCode).toBe(400);
      const mine = await call('PUT', `${url}/review`, rider, { stars: 4, text: 'خوب بود' });
      expect(mine.statusCode, mine.body).toBe(200);
      expect(mine.json()).toMatchObject({ stars: 4, moderation: 'pending' });

      const seen = async () => reviewListSchema.parse((await call('GET', `${url}/reviews`)).json());
      expect(await seen()).toEqual({ rating: null, items: [] });
      expect((await call('GET', url)).json().rating).toBeNull();

      const item = (await queue()).find((x) => x.id === mine.json().id)!;
      expect(item).toMatchObject({ kind, subjectName: expect.any(String) });
      const ok = { decision: 'approved', version: item.version };
      expect((await decide(kind, item.id, ok, editor)).statusCode).toBe(403);
      expect((await decide(kind, item.id, ok)).statusCode).toBe(200);
      expect(await seen()).toMatchObject({
        rating: { avg: 4, count: 1 },
        items: [{ stars: 4, text: 'خوب بود', author: null }],
      });
      expect((await call('GET', url)).json().rating).toEqual({ avg: 4, count: 1 });
      expect(JSON.stringify(await seen())).not.toMatch(/\+98|phone/);

      await call('PUT', `${url}/review`, rider, { stars: 1, text: 'نظرم عوض شد' });
      expect((await seen()).rating).toBeNull();
      const audit = await h.deps.prisma.auditLog.findFirst({ where: { entityId: item.id } });
      expect(audit).toMatchObject({ action: 'review.moderate' });
    },
  );

  it('a moderator cannot approve a text that changed after they read it', async () => {
    const who = await h.as('rider');
    const id = (
      await call('PUT', `/routes/${routeId}/review`, who, { stars: 5, text: 'عالی' })
    ).json().id;
    const { version } = (await queue()).find((x) => x.id === id)!;
    await call('PUT', `/routes/${routeId}/review`, who, { stars: 5, text: 'متن دیگر' });
    const r = await decide('routes', id, { decision: 'approved', version });
    expect(r.json()).toMatchObject({ error: 'review_changed' });
  });

  it('a refusal needs a reason, which only the author sees', async () => {
    const who = await h.as('rider');
    const id = (
      await call('PUT', `/places/${placeId}/review`, who, { stars: 1, text: 'تبلیغ' })
    ).json().id;
    const { version } = (await queue()).find((x) => x.id === id)!;
    expect((await decide('places', id, { decision: 'rejected', version })).statusCode).toBe(400);
    const no = { decision: 'rejected', version, reason: 'تبلیغ است' };
    expect((await decide('places', id, no)).statusCode).toBe(200);
    expect((await call('GET', `/places/${placeId}/review`, who)).json()).toMatchObject({
      moderation: 'rejected',
      rejectReason: 'تبلیغ است',
    });
    expect((await call('GET', `/places/${placeId}/reviews`)).body).not.toContain('تبلیغ');
    expect((await call('DELETE', `/places/${placeId}/review`, who)).statusCode).toBe(204);
    expect((await call('GET', `/places/${placeId}/review`, who)).json()).toBeNull();
  });

  it('a photo waits with its review, loses its GPS, and is public only after approval', async () => {
    const who = await h.as('rider');
    const url = `/routes/${routeId}/review`;
    expect((await upload(`${url}/photo`, who, await photo(), 'PUT')).statusCode).toBe(404);
    const id = (await call('PUT', url, who, { stars: 5 })).json().id;
    const up = await upload(`${url}/photo`, who, await photo(), 'PUT');
    expect(up.statusCode, up.body).toBe(200);
    const file = up.json().photoUrl as string;
    expect((await call('GET', file)).statusCode).toBe(404);
    const item = (await queue()).find((x) => x.id === id)! as unknown as {
      version: string;
      photoUrl: string;
    };
    expect((await call('GET', item.photoUrl, moderator)).statusCode).toBe(200);
    await decide('routes', id, { decision: 'approved', version: item.version });
    const img = await call('GET', file);
    expect(img.statusCode).toBe(200);
    expect((await sharp(img.rawPayload).metadata()).exif).toBeUndefined();
  });

  it('unknown or unpublished things cannot be reviewed', async () => {
    const draft = await newRoute();
    expect((await call('PUT', `/routes/${draft.id}/review`, rider, { stars: 3 })).statusCode).toBe(
      404,
    );
    expect(
      (
        await call('PUT', `/places/00000000-0000-4000-8000-000000000000/review`, rider, {
          stars: 3,
        })
      ).statusCode,
    ).toBe(404);
  });
});

describe('seed routes', () => {
  it('are published as seed data, and an admin change survives the next seed run', async () => {
    const n = await seedRoutes(h.deps.prisma);
    expect(n).toBeGreaterThanOrEqual(10);
    const chalus = await h.deps.prisma.route.findUniqueOrThrow({ where: { slug: 'chalus-road' } });
    expect(chalus).toMatchObject({ source: 'seed', status: 'published' });
    const edited = await call('PATCH', `/admin/routes/${chalus.id}`, editor, { title: 'چالوس' });
    expect(edited.json()).toMatchObject({ title: 'چالوس', source: 'admin' });
    await seedRoutes(h.deps.prisma);
    expect(
      await h.deps.prisma.route.findUniqueOrThrow({ where: { slug: 'chalus-road' } }),
    ).toMatchObject({ title: 'چالوس' });
    await h.deps.prisma.route.update({ where: { id: chalus.id }, data: { source: 'seed' } });
    await seedRoutes(h.deps.prisma);
  });
});
