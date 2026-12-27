/** M7: ad slots, direct ads, sponsored places and their counts, against real PostGIS + Redis. */
import { AD_SLOTS_FA, adsOverviewSchema, adSchema, analyticsSchema } from '@ride/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { harness } from './test/harness';

type H = Awaited<ReturnType<typeof harness>>;
type Headers = Record<string, string>;
let h: H;
let editor: Headers;
let moderator: Headers;
let rider: Headers;
const places: string[] = [];
const ads: string[] = [];

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  headers?: Headers,
  payload?: object,
) => h.app.inject({ method, url, ...(headers && { headers }), ...(payload && { payload }) });
/** a Tehran day, `n` days from now */
const day = (n: number) =>
  new Date(Date.now() + 210 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);
const BODY = {
  advertiser: 'فروشگاه آزمون',
  title: 'کلاه ایمنی',
  body: null,
  url: 'https://example.com/helmet',
  slots: ['trips_list'],
  startsOn: day(-1),
  endsOn: day(1),
};
async function newAd(over: object = {}) {
  const r = await call('POST', '/admin/ads', editor, { ...BODY, ...over });
  expect(r.statusCode, r.body).toBe(201);
  ads.push(r.json().id);
  return r.json().id as string;
}
async function newPlace(name = 'رستوران آزمون', categoryKey = 'fuel') {
  const r = await call('POST', '/admin/places', editor, {
    categoryKey,
    name,
    lat: 31.5,
    lon: 56.5,
  });
  places.push(r.json().id);
  return r.json().id as string;
}
const overview = async () =>
  adsOverviewSchema.parse((await call('GET', '/admin/ads', moderator)).json());
const slotOn = (slot: string, enabled: boolean) =>
  call('PUT', `/admin/ad-slots/${slot}`, editor, { enabled });

beforeAll(async () => {
  h = await harness({ ADS_PROVIDER: 'mock' });
  // ads left by a developer would be picked instead of the ones made here
  await h.deps.prisma.ad.deleteMany({ where: { advertiser: BODY.advertiser } });
  [editor, moderator, rider] = [await h.as('editor'), await h.as('moderator'), await h.as('rider')];
});
afterAll(async () => {
  await h.deps.prisma.adPlacement.updateMany({ data: { enabled: true } });
  await h.deps.prisma.ad.deleteMany({ where: { id: { in: ads } } });
  await h.deps.prisma.place.deleteMany({ where: { id: { in: places } } });
  await h.deps.prisma.adCount.deleteMany({ where: { ref: { in: [...ads, ...places] } } });
  await h.close();
});

describe('ad slots', () => {
  it('a slot without a direct ad is filled by the network, told only which slot it is', async () => {
    const fill = vi.spyOn(h.deps.providers.ads, 'fill');
    const r = await call('GET', '/ads/ride_summary', rider);
    expect(adSchema.parse(r.json())).toMatchObject({ id: 'network:mock', sample: true });
    expect(fill.mock.calls).toEqual([['ride_summary']]);
    fill.mockRestore();
  });

  it('there is no slot on the map, navigation, recording or SOS', async () => {
    expect(Object.keys(AD_SLOTS_FA).sort()).toEqual([
      'journal',
      'place_detail',
      'ride_summary',
      'route_detail',
      'trips_list',
    ]);
    for (const slot of ['map', 'navigation', 'ride', 'sos', 'crash', 'hazard'])
      expect((await call('GET', `/ads/${slot}`, rider)).statusCode).toBe(400);
  });

  it('a direct ad comes first, only in its slots and only between its dates', async () => {
    const id = await newAd();
    const at = async (slot: string) => (await call('GET', `/ads/${slot}`, rider)).json();
    expect(await at('trips_list')).toEqual({
      id,
      advertiser: BODY.advertiser,
      title: BODY.title,
      body: null,
      url: BODY.url,
      sample: false,
    });
    expect((await at('journal')).id).toBe('network:mock');
    for (const dates of [
      { startsOn: day(1), endsOn: day(2) },
      { startsOn: day(-2), endsOn: day(-1) },
    ]) {
      expect(
        (await call('PUT', `/admin/ads/${id}`, editor, { ...BODY, ...dates })).statusCode,
      ).toBe(200);
      expect((await at('trips_list')).id).toBe('network:mock');
    }
    // the last day counts
    await call('PUT', `/admin/ads/${id}`, editor, { ...BODY, startsOn: day(0), endsOn: day(0) });
    expect((await at('trips_list')).id).toBe(id);
    expect((await call('DELETE', `/admin/ads/${id}`, editor)).statusCode).toBe(204);
  });

  it('a slot that is switched off is empty, and a broken network is an empty slot', async () => {
    expect((await slotOn('journal', false)).statusCode).toBe(200);
    expect((await call('GET', '/ads/journal', rider)).json()).toBeNull();
    await slotOn('journal', true);
    const fill = vi.spyOn(h.deps.providers.ads, 'fill').mockRejectedValue(new Error('down'));
    const r = await call('GET', '/ads/journal', rider);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toBeNull();
    fill.mockRestore();
  });

  it('refuses a link that is not https, dates the wrong way round, and no slot', async () => {
    for (const bad of [
      { url: 'http://example.com' },
      { url: 'javascript:alert(1)' },
      { startsOn: day(2), endsOn: day(1) },
      { slots: [] },
    ])
      expect((await call('POST', '/admin/ads', editor, { ...BODY, ...bad })).statusCode).toBe(400);
  });
});

describe('counts', () => {
  it('counts views and clicks per day without the rider', async () => {
    const id = await newAd({ slots: ['route_detail'] });
    const send = (by: Headers, event: string) =>
      call('POST', '/ads/route_detail/events', by, { id, event });
    const read = async () => (await overview()).ads.find((a) => a.id === id)!;
    for (let i = 0; i < 2; i++) expect((await send(rider, 'view')).statusCode).toBe(204);
    await send(rider, 'click');
    // a second rider is a second view; staff trying it out is none
    await send(await h.as('rider'), 'view');
    await send(editor, 'view');
    expect(await read()).toMatchObject({ views: 2, clicks: 1 });
    const cols = await h.deps.prisma.$queryRaw<{ name: string }[]>`
      SELECT column_name::text AS name FROM information_schema.columns WHERE table_name = 'AdCount'`;
    expect(cols.map((c) => c.name).sort()).toEqual(['clicks', 'day', 'ref', 'slot', 'views']);
  });

  it('counts nothing for an ad that does not exist', async () => {
    const id = randomUUID();
    expect(
      (await call('POST', '/ads/journal/events', rider, { id, event: 'view' })).statusCode,
    ).toBe(404);
    expect(await h.deps.prisma.adCount.count({ where: { ref: id } })).toBe(0);
  });

  it('are in the analytics, per slot', async () => {
    const read = async () =>
      analyticsSchema.parse((await call('GET', '/admin/analytics?days=7', moderator)).json()).ads;
    const id = await newAd({ slots: ['journal'] });
    const views = (a: Awaited<ReturnType<typeof read>>) =>
      a.slots.find((s) => s.slot === 'journal')!.views;
    const before = await read();
    expect(before.slots).toHaveLength(5);
    await call('POST', '/ads/journal/events', rider, { id, event: 'view' });
    expect(views(await read()) - views(before)).toBe(1);
  });
});

describe('sponsored places', () => {
  const live = async () => (await call('GET', '/sponsored-places', rider)).json();
  const sponsor = (id: string, over: object = {}, by = editor) =>
    call('PUT', `/admin/places/${id}/sponsorship`, by, {
      label: 'صبحانه از ۶ صبح',
      startsOn: day(0),
      endsOn: day(3),
      ...over,
    });
  const list = async () =>
    (await call('GET', '/places?bbox=56.4,31.4,56.6,31.6&category=fuel')).json() as {
      id: string;
      sponsored: object | null;
    }[];

  it('is marked with its label between its dates, and never moves up in the list', async () => {
    const [a, b] = [await newPlace('الف'), await newPlace('ی')];
    const order = async () => (await list()).map((p) => p.id).filter((x) => x === a || x === b);
    expect(await order()).toEqual([a, b]);
    expect((await sponsor(b)).statusCode).toBe(200);
    expect(await order()).toEqual([a, b]);
    const mark = { label: 'صبحانه از ۶ صبح', endsOn: day(3) };
    expect((await list()).find((p) => p.id === b)!.sponsored).toEqual(mark);
    expect((await list()).find((p) => p.id === a)!.sponsored).toBeNull();
    expect(await live()).toContainEqual(expect.objectContaining({ placeId: b, ...mark }));

    await sponsor(b, { startsOn: day(1) });
    expect((await list()).find((p) => p.id === b)!.sponsored).toBeNull();
    expect((await live()).some((s: { placeId: string }) => s.placeId === b)).toBe(false);
    await sponsor(b);
    expect((await call('DELETE', `/admin/places/${b}/sponsorship`, editor)).statusCode).toBe(204);
    expect((await live()).some((s: { placeId: string }) => s.placeId === b)).toBe(false);
  });

  it('needs a label and dates, an editor, and is in the audit log', async () => {
    const id = await newPlace();
    expect((await sponsor(id, { label: ' ' })).statusCode).toBe(400);
    expect((await sponsor(id, { startsOn: day(4) })).statusCode).toBe(400);
    expect((await sponsor(id, {}, moderator)).statusCode).toBe(403);
    expect((await sponsor(randomUUID())).statusCode).toBe(404);
    // someone who is hurt looks for a hospital, not for an offer
    const hospital = await newPlace('بیمارستان آزمون', 'hospital');
    expect((await sponsor(hospital)).json()).toMatchObject({ error: 'emergency_place' });
    await sponsor(id);
    const row = await h.deps.prisma.auditLog.findFirst({
      where: { entityId: id, action: 'sponsorship.set' },
    });
    expect(row?.after).toMatchObject({ label: 'صبحانه از ۶ صبح' });
  });

  it('counts results and opened cards of sponsored places only', async () => {
    const [paid, free] = [await newPlace(), await newPlace()];
    await sponsor(paid);
    const send = (event: string) =>
      call('POST', '/sponsored-places/events', rider, { event, ids: [paid, free] });
    expect((await send('view')).statusCode).toBe(204);
    await send('click');
    expect((await overview()).places.find((p) => p.placeId === paid)).toMatchObject({
      views: 1,
      clicks: 1,
    });
    expect(await h.deps.prisma.adCount.count({ where: { ref: free } })).toBe(0);
  });
});
