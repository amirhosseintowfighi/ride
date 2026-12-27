/**
 * M2a: places, categories, photo upload → thumbnails job → moderation, against real
 * PostGIS + Redis. Storage is a temp directory (the S3 provider has its own contract test).
 */
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { jobHandlers } from './jobs/handlers';
import { claim, drain, enqueue, finish, MAX_ATTEMPTS } from './jobs/queue';
import { PHOTO_THUMBNAILS_JOB } from './places/photos';
import { harness } from './test/harness';

let h: Awaited<ReturnType<typeof harness>>;
let editor: Record<string, string>;
let moderator: Record<string, string>;
let rider: Record<string, string>;
const created: string[] = [];
const CAT = `it_${Date.now().toString(36)}`;

// a real spot in Gilan (Masuleh), only used as a coordinate for test rows
const AT = { lat: 37.153, lon: 48.987 };

async function newPlace(extra: object = {}) {
  const r = await h.app.inject({
    method: 'POST',
    url: '/admin/places',
    headers: editor,
    payload: { categoryKey: 'fuel', name: `جایگاه آزمایشی ${Date.now()}`, ...AT, ...extra },
  });
  expect(r.statusCode, r.body).toBe(201);
  created.push(r.json().id);
  return r.json();
}

async function jpegWithGps(): Promise<Buffer> {
  return sharp({
    create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 40 } },
  })
    .jpeg()
    .withExif({
      IFD0: { Make: 'TestCam', Model: 'X1' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '37/1 9/1 0/1' },
    })
    .toBuffer();
}

function multipart(file: Buffer, filename: string, contentType: string, caption?: string) {
  const boundary = '----ride' + Date.now();
  const parts: Buffer[] = [];
  if (caption)
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="caption"\r\n\r\n${caption}\r\n`,
      ),
    );
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    ),
  );
  parts.push(file, Buffer.from(`\r\n--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(parts),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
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
  await h.deps.prisma.place.deleteMany({ where: { id: { in: created } } });
  await h.deps.prisma.placeCategory.deleteMany({ where: { key: CAT } });
  await h.deps.prisma.job.deleteMany({ where: { kind: { startsWith: 'it.' } } });
  await h.close();
});

describe('places', () => {
  it('editor creates a place; riders see it by bbox without the internal tested note', async () => {
    const p = await newPlace({
      phone: '۰۱۳ ۴۴۷۵ ۷۰۰۰',
      verified: true,
      testedNote: 'ما خودمان آنجا بنزین زدیم؛ تمیز و سریع',
      fuelTypes: ['regular', 'super'],
    });
    expect(p).toMatchObject({
      phone: '013 4475 7000',
      verified: true,
      source: 'admin',
      fuelTypes: ['regular', 'super'],
    });
    expect(p.lat).toBeCloseTo(AT.lat, 6);
    expect(p.lon).toBeCloseTo(AT.lon, 6);

    const list = await h.app.inject({ url: `/places?bbox=48.9,37.1,49.1,37.2&category=fuel` });
    expect(list.statusCode).toBe(200);
    const mine = list.json().find((x: { id: string }) => x.id === p.id);
    expect(mine).toMatchObject({ name: p.name, verified: true });
    expect(mine).not.toHaveProperty('testedNote');
    expect(JSON.stringify(list.json())).not.toContain('بنزین زدیم');

    const audit = await h.deps.prisma.auditLog.findFirst({
      where: { entityId: p.id, action: 'place.create' },
    });
    expect(audit?.after).toMatchObject({ testedNote: expect.any(String) });
  });

  it('verified requires a tested note: on create, on update, and in the database', async () => {
    const bad = await h.app.inject({
      method: 'POST',
      url: '/admin/places',
      headers: editor,
      payload: { categoryKey: 'fuel', name: 'x', ...AT, verified: true },
    });
    expect(bad.statusCode).toBe(400);
    const p = await newPlace();
    const patch = await h.app.inject({
      method: 'PATCH',
      url: `/admin/places/${p.id}`,
      headers: editor,
      payload: { verified: true },
    });
    expect(patch.json()).toMatchObject({ error: 'verified_requires_tested_note' });
    await expect(
      h.deps.prisma.place.update({ where: { id: p.id }, data: { verified: true } }),
    ).rejects.toThrow(/Place_verified_needs_note_check/);
  });

  it('editing an OSM-imported place claims it (source admin) but keeps the osmId', async () => {
    const p = await newPlace();
    await h.deps.prisma.place.update({
      where: { id: p.id },
      data: { source: 'osm', osmId: `node/${Date.now()}` },
    });
    const r = await h.app.inject({
      method: 'PATCH',
      url: `/admin/places/${p.id}`,
      headers: editor,
      payload: { openingHours: 'Mo-Su 00:00-24:00' },
    });
    expect(r.statusCode, r.body).toBe(200);
    const row = await h.deps.prisma.place.findUniqueOrThrow({ where: { id: p.id } });
    expect(row.source).toBe('admin');
    expect(row.osmId).toMatch(/^node\/\d+$/);
  });

  it('the seeded OSM places are served by bbox (CI runs db:seed first)', async () => {
    const r = await h.app.inject({
      url: '/places?bbox=49.54,37.24,49.64,37.31&category=fuel,hospital',
    });
    expect(r.statusCode).toBe(200);
    const osm = r.json().filter((p: { source: string }) => p.source === 'osm');
    expect(osm.length).toBeGreaterThanOrEqual(10); // Rasht: fuel + hospitals from the seed
    expect(osm.every((p: { verified: boolean }) => !p.verified)).toBe(true);
  });

  it('rejects a bbox that is too large and coordinates outside Iran', async () => {
    expect((await h.app.inject({ url: '/places?bbox=40,20,60,40' })).statusCode).toBe(400);
    const r = await h.app.inject({
      method: 'POST',
      url: '/admin/places',
      headers: editor,
      payload: { categoryKey: 'fuel', name: 'x', lat: 48.98, lon: 37.15 },
    });
    expect(r.statusCode).toBe(400);
  });

  it('RBAC: moderators read but cannot write places; riders have no admin access', async () => {
    expect((await h.app.inject({ url: '/admin/places', headers: moderator })).statusCode).toBe(200);
    const w = await h.app.inject({
      method: 'POST',
      url: '/admin/places',
      headers: moderator,
      payload: { categoryKey: 'fuel', name: 'x', ...AT },
    });
    expect(w.statusCode).toBe(403);
    expect((await h.app.inject({ url: '/admin/places', headers: rider })).statusCode).toBe(403);
  });

  it('categories: create, rename, and refuse to delete one in use', async () => {
    const c = await h.app.inject({
      method: 'POST',
      url: '/admin/place-categories',
      headers: editor,
      payload: { key: CAT, nameFa: 'آزمایشی', icon: 'flag', order: 99 },
    });
    expect(c.statusCode, c.body).toBe(201);
    const u = await h.app.inject({
      method: 'PATCH',
      url: `/admin/place-categories/${CAT}`,
      headers: editor,
      payload: { nameFa: 'آزمایشی ۲' },
    });
    expect(u.json().nameFa).toBe('آزمایشی ۲');
    await newPlace({ categoryKey: CAT });
    const d = await h.app.inject({
      method: 'DELETE',
      url: `/admin/place-categories/${CAT}`,
      headers: editor,
    });
    expect(d.json()).toMatchObject({ error: 'category_in_use' });
  });
});

describe('photos', () => {
  it('upload strips EXIF/GPS, thumbnails come from the job, riders see it only after approval', async () => {
    const p = await newPlace();
    const m = multipart(await jpegWithGps(), 'a.jpg', 'image/jpeg', 'ورودی جایگاه');
    const up = await h.app.inject({
      method: 'POST',
      url: `/admin/places/${p.id}/photos`,
      headers: { ...editor, ...m.headers },
      payload: m.payload,
    });
    expect(up.statusCode, up.body).toBe(201);
    const photo = up.json();
    expect(photo).toMatchObject({
      moderation: 'pending',
      width: 2048,
      height: 1365,
      caption: 'ورودی جایگاه',
      thumbUrl: null,
    });

    const row = await h.deps.prisma.placePhoto.findUniqueOrThrow({ where: { id: photo.id } });
    const stored = (await h.deps.providers.storage.get(row.storageKey))!;
    const meta = await sharp(stored).metadata();
    expect(meta.exif).toBeUndefined();
    expect(stored.includes(Buffer.from('TestCam'))).toBe(false);

    // thumbnails: queued in the same transaction as the row
    // only this kind: account.itest.ts waits for its own jobs, with its own storage
    const thumbnails = {
      [PHOTO_THUMBNAILS_JOB]: jobHandlers(h.deps)[PHOTO_THUMBNAILS_JOB]!,
    };
    expect(await drain(h.deps.prisma, thumbnails)).toBeGreaterThanOrEqual(1);
    const done = await h.deps.prisma.placePhoto.findUniqueOrThrow({ where: { id: photo.id } });
    const thumb = await sharp((await h.deps.providers.storage.get(done.thumbKey!))!).metadata();
    expect([thumb.format, Math.max(thumb.width, thumb.height)]).toEqual(['webp', 320]);

    // pending: invisible to riders, also as a file
    expect((await h.app.inject({ url: `/places/${p.id}` })).json().photos).toEqual([]);
    expect((await h.app.inject({ url: `/media/photos/${photo.id}/thumb` })).statusCode).toBe(404);

    // editors can't moderate; moderators can; a rejection needs a reason
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: `/admin/photos/${photo.id}/moderation`,
          headers: editor,
          payload: { decision: 'approved' },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: `/admin/photos/${photo.id}/moderation`,
          headers: moderator,
          payload: { decision: 'rejected' },
        })
      ).statusCode,
    ).toBe(400);
    const ok = await h.app.inject({
      method: 'POST',
      url: `/admin/photos/${photo.id}/moderation`,
      headers: moderator,
      payload: { decision: 'approved' },
    });
    expect(ok.json().moderation).toBe('approved');

    const pub = (await h.app.inject({ url: `/places/${p.id}` })).json();
    expect(pub.photos).toEqual([
      expect.objectContaining({ id: photo.id, thumbUrl: `/media/photos/${photo.id}/thumb` }),
    ]);
    const file = await h.app.inject({ url: pub.photos[0].thumbUrl });
    expect([file.statusCode, file.headers['content-type']]).toEqual([200, 'image/webp']);
  });

  it('a malformed multipart body is a 400, not a 500', async () => {
    const p = await newPlace();
    const r = await h.app.inject({
      method: 'POST',
      url: `/admin/places/${p.id}/photos`,
      headers: { ...editor, 'content-type': 'multipart/form-data; boundary=nope' },
      payload: 'garbage',
    });
    expect(r.statusCode).toBe(400);
  });

  it('refuses non-images (415) and files over 10 MB (413)', async () => {
    const p = await newPlace();
    const txt = multipart(Buffer.from('not an image'), 'a.txt', 'text/plain');
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: `/admin/places/${p.id}/photos`,
          headers: { ...editor, ...txt.headers },
          payload: txt.payload,
        })
      ).statusCode,
    ).toBe(415);
    const big = multipart(Buffer.alloc(10 * 1024 * 1024 + 10, 1), 'big.jpg', 'image/jpeg');
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: `/admin/places/${p.id}/photos`,
          headers: { ...editor, ...big.headers },
          payload: big.payload,
        })
      ).statusCode,
    ).toBe(413);
    expect(await h.deps.prisma.placePhoto.count({ where: { placeId: p.id } })).toBe(0);
  });

  it('deleting a place removes its photo files', async () => {
    const p = await newPlace();
    const m = multipart(await jpegWithGps(), 'a.jpg', 'image/jpeg');
    const photo = (
      await h.app.inject({
        method: 'POST',
        url: `/admin/places/${p.id}/photos`,
        headers: { ...editor, ...m.headers },
        payload: m.payload,
      })
    ).json();
    const { storageKey } = await h.deps.prisma.placePhoto.findUniqueOrThrow({
      where: { id: photo.id },
    });
    expect(await h.deps.providers.storage.exists(storageKey)).toBe(true);
    expect(
      (await h.app.inject({ method: 'DELETE', url: `/admin/places/${p.id}`, headers: editor }))
        .statusCode,
    ).toBe(204);
    expect(await h.deps.providers.storage.exists(storageKey)).toBe(false);
  });
});

describe('job queue', () => {
  it('retries with backoff, then marks the job failed after MAX_ATTEMPTS', async () => {
    const job = await enqueue(h.deps.prisma, 'it.fail', { n: 1 });
    for (let i = 1; i <= MAX_ATTEMPTS; i++) {
      await h.deps.prisma.job.update({ where: { id: job.id }, data: { runAfter: new Date(0) } });
      const c = await claim(h.deps.prisma, ['it.fail']);
      expect(c?.attempts).toBe(i);
      await finish(h.deps.prisma, c!, new Error('boom'));
    }
    const end = await h.deps.prisma.job.findUniqueOrThrow({ where: { id: job.id } });
    expect([end.status, end.lastError]).toEqual(['failed', 'boom']);
  });

  it('two concurrent claims never get the same job', async () => {
    await enqueue(h.deps.prisma, 'it.once', {});
    const [a, b] = await Promise.all([
      claim(h.deps.prisma, ['it.once']),
      claim(h.deps.prisma, ['it.once']),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
  });
});
