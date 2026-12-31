/** What the public web needs: search, the map, the sitemap, pictures for links, visitors without an account. */
import {
  mapPlacesSchema,
  normalizeFa,
  searchAnswerSchema,
  sitemapSchema,
  tehranDay,
} from '@ride/shared';
import { randomInt, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { harness } from './test/harness';

type H = Awaited<ReturnType<typeof harness>>;
const KEY = 'web_key_for_the_test_0123456789abcdef';
let h: H;
/** two tests at once must not find each other's rows */
const word = `زرافشان${randomUUID().replace(/[^a-f]/g, '')}`;
const at = { lat: 32 + Math.random() / 10, lon: 56 + Math.random() / 10 };
const places: string[] = [];
const ip = () => `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
const get = (url: string, headers: Record<string, string> = {}, remoteAddress = ip()) =>
  h.app.inject({ url, headers, remoteAddress });

async function addPlace(name: string, over: { categoryKey?: string; verified?: boolean } = {}) {
  const p = await h.deps.prisma.place.create({
    data: {
      name,
      categoryKey: 'repair',
      source: 'admin',
      ...over,
      ...(over.verified && { testedNote: 'آزمون' }),
    },
  });
  await h.deps.prisma
    .$executeRaw`UPDATE "Place" SET point = ST_SetSRID(ST_MakePoint(${at.lon}, ${at.lat}), 4326) WHERE id = ${p.id}::uuid`;
  places.push(p.id);
  return p.id;
}
const sponsor = (placeId: string, label = 'تعمیر در راه') => {
  const day = new Date(tehranDay(Date.now()));
  return h.deps.prisma.sponsorshipCampaign.create({
    data: { placeId, placeName: '', status: 'active', days: 1, label, startsOn: day, endsOn: day },
  });
};
const search = async (q: string) =>
  searchAnswerSchema.parse((await get(`/search?q=${encodeURIComponent(q)}`)).json());

beforeAll(async () => {
  h = await harness({ WEB_API_KEY: KEY, WEB_URL: 'https://web.example' });
});
afterAll(async () => {
  await h.deps.prisma.place.deleteMany({ where: { id: { in: places } } });
  await h.close();
});

it('search names survive a restored backup, which runs without a search path', async () => {
  const [, [row]] = await h.deps.prisma.$transaction([
    h.deps.prisma.$executeRaw`SET LOCAL search_path = ''`,
    h.deps.prisma.$queryRaw<{ words: string }[]>`SELECT public.search_words('آستارا') AS words`,
  ]);
  expect(row!.words).toBe(' استارا');
});

describe('search', () => {
  it('the database normalises like normalizeFa does', async () => {
    const tricky = [
      'كافهٔ عليرضا',
      'آب‌علي، إيران ٱ',
      'مسـجد جامعة',
      'مُحَمَّد',
      '  Camp ۱۲۳ ٤٥٦  Site ',
      'مؤسسه‌ی مسئول',
      '\u200fرستوران\u200e \u2067دنا\u2069',
      'a\u00a0b\tc\nd',
      'أحمد ى',
      '',
    ];
    const names = await h.deps.prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM "Place" UNION SELECT name FROM "Settlement"
      UNION SELECT "nameFa" FROM "Settlement" WHERE "nameFa" IS NOT NULL`;
    const all = [...tricky, ...names.map((n) => n.name)];
    const rows = await h.deps.prisma.$queryRaw<{ name: string; sql: string }[]>`
      SELECT name, normalize_fa(name) AS sql FROM unnest(${all}::text[]) AS name`;
    expect(rows).toHaveLength(all.length);
    expect(rows.filter((r) => r.sql !== normalizeFa(r.name))).toEqual([]);
  });

  it('finds by the start of any word, whatever keyboard it was typed on', async () => {
    const id = await addPlace(`تعمیرگاه ${word} کیان`);
    for (const q of [word, word.slice(0, -1), `كیان ${word}`, `${word} تعميرگاه`]) {
      const { hits } = await search(q);
      expect(
        hits.map((x) => x.id),
        q,
      ).toContain(id);
    }
    expect((await search(word.slice(1))).hits).toEqual([]); // the middle of a word
    expect((await search(`${word} شیراز`)).hits).toEqual([]);
  });

  it('typed % and _ are letters, not wildcards', async () => {
    await addPlace(`لاستیک ${word}`);
    expect((await search(`${word.slice(0, 4)}%`)).hits).toEqual([]);
    expect((await search('_')).hits).toEqual([]);
  });

  it('a sponsor has its mark and no better place in the list', async () => {
    const [a, b] = [await addPlace(`${word} الف`), await addPlace(`${word} ب`, { verified: true })];
    const before = (await search(word)).hits.map((x) => x.id);
    await sponsor(a);
    const { hits } = await search(word);
    expect(hits.map((x) => x.id)).toEqual(before);
    expect(before.indexOf(b)).toBeLessThan(before.indexOf(a));
    const marks = new Map(hits.map((x) => [x.id, x.kind === 'place' && x.sponsored]));
    expect(marks.get(a)).toMatchObject({ label: 'تعمیر در راه' });
    expect(marks.get(b)).toBeNull();
  });

  it('finds curated routes by their title', async () => {
    const { routes } = await search('ماسوله');
    expect(routes.map((r) => r.slug)).toContain('fuman-masuleh');
  });

  it('has a limit per visitor', async () => {
    const one = ip();
    const codes: number[] = [];
    for (let i = 0; i < 61; i++) codes.push((await get('/search?q=x', {}, one)).statusCode);
    expect(codes.filter((c) => c === 200)).toHaveLength(60);
    expect(codes.at(-1)).toBe(429);
    expect((await get('/search?q=x')).statusCode).toBe(200);
  });
});

describe('who is asking', () => {
  it('the web app speaks for its visitors, and only with the key', async () => {
    const [server, visitor] = [ip(), ip()];
    const as = (key: string, who: string) =>
      get('/search?q=x', { 'x-web-key': key, 'x-visitor-ip': who }, server);
    for (let i = 0; i < 61; i++) await as(KEY, visitor);
    expect((await as(KEY, visitor)).statusCode).toBe(429);
    expect((await as(KEY, ip())).statusCode).toBe(200); // another visitor of the same web server
    expect((await as(KEY, 'not an address')).statusCode).toBe(200); // counts for the server
    // without the key a made-up address changes nothing
    const liar = ip();
    const codes: number[] = [];
    for (let i = 0; i < 61; i++)
      codes.push(
        (await get('/search?q=x', { 'x-web-key': 'wrong', 'x-visitor-ip': ip() }, liar)).statusCode,
      );
    expect(codes.at(-1)).toBe(429);
  });
});

describe('the map', () => {
  it('gives light dots for an area of any size, and says when there are more', async () => {
    const id = await addPlace(`${word} نقشه`);
    await sponsor(id);
    const near = `${at.lon - 0.01},${at.lat - 0.01},${at.lon + 0.01},${at.lat + 0.01}`;
    const m = mapPlacesSchema.parse((await get(`/map/places?bbox=${near}`)).json());
    expect(m.more).toBe(false);
    expect(m.places.find((p) => p.id === id)).toMatchObject({
      sponsored: true,
      category: 'repair',
    });
    const fuel = (await get(`/map/places?bbox=${near}&category=fuel`)).json();
    expect(fuel.places).toEqual([]);
    expect((await get('/map/places?bbox=44,24,64,40')).statusCode).toBe(200);
    expect((await get('/map/places?bbox=64,24,44,40')).statusCode).toBe(400);
  });

  it('says honestly when there is no overview map', async () => {
    const r = await get('/basemap');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ map: null });
  });

  it('serves the overview in pieces', async () => {
    const file = Buffer.from('0123456789');
    const { storage } = h.deps.providers;
    await storage.put('basemap/overview-20261225.pmtiles', file, 'application/vnd.pmtiles');
    const about = { version: '20261225', bytes: file.length, maxZoom: 7 };
    await storage.put(
      'basemap/overview.json',
      Buffer.from(JSON.stringify(about)),
      'application/json',
    );
    const o = (await get('/basemap')).json().map;
    expect(o).toEqual({ url: '/basemap/20261225.pmtiles', maxZoom: 7 });
    const part = await get(o.url, { range: 'bytes=2-4' });
    expect(part.statusCode).toBe(206);
    expect(part.body).toBe('234');
    expect(part.headers['content-range']).toBe('bytes 2-4/10');
    expect((await get('/basemap/20200101.pmtiles')).statusCode).toBe(404);
  });
});

describe('pages and links', () => {
  it('a route by its slug, never a draft', async () => {
    const r = await get('/routes/by-slug/fuman-masuleh');
    expect(r.json()).toMatchObject({ slug: 'fuman-masuleh' });
    expect(r.json().line.length).toBeGreaterThan(1);
    const slug = `it-w-${randomUUID()}`;
    const { id } = await h.deps.prisma.route.create({ data: { slug, title: 'پیش‌نویس' } });
    expect((await get(`/routes/by-slug/${slug}`)).statusCode).toBe(404);
    const map = sitemapSchema.parse((await get('/sitemap')).json());
    await h.deps.prisma.route.delete({ where: { id } });
    expect(map.routes.map((x) => x.slug)).toContain('fuman-masuleh');
    expect(map.routes.map((x) => x.slug)).not.toContain(slug);
    expect(map.places.length).toBeGreaterThan(80);
  });

  it('draws a picture for a link to a place and a route', async () => {
    const id = await addPlace(`${word} تصویر`);
    for (const url of [`/og/places/${id}`, '/og/routes/fuman-masuleh']) {
      const r = await get(url);
      expect(r.statusCode, url).toBe(200);
      expect(r.headers['content-type']).toBe('image/png');
      const meta = await sharp(r.rawPayload).metadata();
      expect([meta.width, meta.height]).toEqual([1200, 630]);
      const corner = { left: 0, top: 0, width: 1, height: 1 };
      const [red, green, blue] = await sharp(r.rawPayload).extract(corner).raw().toBuffer();
      expect([red, green, blue], url).toEqual([0x0b, 0x0e, 0x11]); // the ground of the dark theme
    }
    expect((await get(`/og/places/${randomUUID()}`)).statusCode).toBe(404);
  });

  it('a link shared from a phone goes on to the web page', async () => {
    const r = await get('/t/abcdefgh12345678');
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toBe('https://web.example/t/abcdefgh12345678');
  });
});

describe('ads for visitors without an account', () => {
  const views = async (ref: string) =>
    (await h.deps.prisma.adCount.aggregate({ where: { ref }, _sum: { views: true } }))._sum.views ??
    0;
  const event = (url: string, body: object, who: string, headers: Record<string, string> = {}) =>
    h.app.inject({ method: 'POST', url, payload: body, remoteAddress: who, headers });

  it('sees the ad of a page and counts once a minute', async () => {
    const day = new Date(tehranDay(Date.now()));
    const ad = await h.deps.prisma.ad.create({
      data: {
        advertiser: 'آزمون',
        title: 'آزمون',
        url: 'https://example.com',
        slots: ['place_detail'],
        startsOn: day,
        endsOn: day,
      },
    });
    try {
      expect((await get('/ads/place_detail')).json()).toMatchObject({ title: expect.any(String) });
      const who = ip();
      for (let i = 0; i < 3; i++)
        expect(
          (await event('/ads/place_detail/events', { id: ad.id, event: 'view' }, who)).statusCode,
        ).toBe(204);
      expect(await views(ad.id)).toBe(1);
      await event('/ads/place_detail/events', { id: ad.id, event: 'view' }, ip());
      expect(await views(ad.id)).toBe(2);
    } finally {
      await h.deps.prisma.ad.delete({ where: { id: ad.id } });
    }
  });

  it('counts a sponsored place; staff still do not count; a broken session is an error', async () => {
    const id = await addPlace(`${word} شمارش`);
    await sponsor(id);
    await event('/sponsored-places/events', { event: 'view', ids: [id] }, ip());
    expect(await views(id)).toBe(1);
    const staff = await h.as('editor');
    await event('/sponsored-places/events', { event: 'view', ids: [id] }, ip(), staff);
    expect(await views(id)).toBe(1);
    const bad = await get('/ads/place_detail', { authorization: 'Bearer nonsense' });
    expect(bad.statusCode).toBe(401);
  });
});

describe('planning without an account', () => {
  const way = {
    waypoints: [
      { lat: 35.6892, lon: 51.389 },
      { lat: 36.655, lon: 51.4204 },
    ],
  };
  const post = (url: string, payload: object, headers: Record<string, string> = {}, who = ip()) =>
    h.app.inject({ method: 'POST', url, payload, headers, remoteAddress: who });
  const model = async () =>
    (
      await h.deps.prisma.motorcycleModel.findFirstOrThrow({
        where: { make: 'BMW', model: 'R 1250 GS' }, // a seeded one: other test files delete theirs
      })
    ).id;

  it('plans, with a fuel plan for a motorcycle from the catalogue', async () => {
    const plain = await post('/trips/plan', way);
    expect(plain.statusCode, plain.body.slice(0, 200)).toBe(200);
    expect(plain.json().fuel).toBeNull();
    const { fuel } = (await post('/trips/plan', { ...way, modelId: await model() })).json();
    expect(fuel).toMatchObject({ bikeId: null, calibrated: false });
    expect(fuel.lowL).toBeLessThan(fuel.highL);
    expect((await post('/trips/plan', { ...way, modelId: randomUUID() })).statusCode).toBe(404);
    // the bikes in garages belong to somebody
    expect((await post('/trips/plan', { ...way, bikeId: randomUUID() })).statusCode).toBe(401);
  });

  it('is limited per visitor', async () => {
    const who = ip();
    const codes: number[] = [];
    for (let i = 0; i < 21; i++) codes.push((await post('/trips/plan', way, {}, who)).statusCode);
    expect(codes.filter((c) => c === 200)).toHaveLength(20);
    expect(codes.at(-1)).toBe(429);
    expect((await post('/trips/plan', way)).statusCode).toBe(200);
  });

  it('keeps the plan for whoever signs in to save it, and shares it', async () => {
    const { planId } = (await post('/trips/plan', { ...way, modelId: await model() })).json();
    const put = (headers: Record<string, string>) =>
      h.app.inject({
        method: 'PUT',
        url: `/trips/${planId}`,
        payload: { planId, title: 'از تهران' },
        headers,
      });
    expect((await put({})).statusCode).toBe(401);
    const rider = await h.as('rider');
    const saved = await put(rider);
    expect(saved.statusCode, saved.body.slice(0, 200)).toBe(200);
    const { slug } = (await post(`/trips/${planId}/share`, {}, rider)).json();
    expect((await get(`/shared/trips/${slug}`)).json()).toMatchObject({ title: 'از تهران' });
  });

  it('finds places by name in the geocoder, with a limit', async () => {
    const who = ip();
    const url = `/geocode?q=${encodeURIComponent('رامسر')}`;
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await get(url, {}, who)).statusCode);
    expect(codes[0]).toBe(200);
    expect(codes.at(-1)).toBe(429);
  });
});

it('sign-in codes are limited per visitor, not per web server', async () => {
  const [server, visitor] = [ip(), ip()];
  const ask = (who: string) =>
    h.app.inject({
      method: 'POST',
      url: '/auth/otp/request',
      payload: { phone: `+98999${String(randomInt(0, 1e7)).padStart(7, '0')}` },
      headers: { 'x-web-key': KEY, 'x-visitor-ip': who },
      remoteAddress: server,
    });
  const codes: number[] = [];
  for (let i = 0; i < 21; i++) codes.push((await ask(visitor)).statusCode);
  expect(codes.filter((c) => c === 202)).toHaveLength(20);
  expect(codes.at(-1)).toBe(429);
  expect((await ask(ip())).statusCode).toBe(202);
});
