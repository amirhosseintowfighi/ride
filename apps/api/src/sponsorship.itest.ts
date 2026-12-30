/** W4: packages, campaigns, payment, review by staff, caps and the numbers for owners. */
import {
  jalaliYearLater,
  addDays,
  DEFAULT_LIMITS,
  tehranDay,
  type AdminCampaign,
  type AdminSponsorship,
  type MySponsorship,
  type Payment,
  type PlaceStats,
  type SponsoredPlace,
} from '@ride/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { deleteAccount } from './account/delete';
import { ProviderError } from './providers/errors';
import { RefundNotSent, type PaymentProvider } from './providers/payment';
import { checkPaymentJob, refundJob } from './sponsorship/payments';
import { harness } from './test/harness';

let h: Awaited<ReturnType<typeof harness>>;
type Headers = Record<string, string>;
let editor: Headers;
let moderator: Headers;
let rider: Headers;
const places: string[] = [];
const packages: string[] = [];
const today = tehranDay(Date.now());
const date = (n: number) => addDays(today, n);
/** in the desert, so that the map shows nothing else */
const AT = { lat: 31.1 + Math.random() / 10, lon: 58.3 + Math.random() / 10 };

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  who?: Headers,
  payload?: object,
) => h.app.inject({ method, url, headers: who, ...(payload && { payload }) });
async function ok<T>(r: Awaited<ReturnType<typeof call>>): Promise<T> {
  expect(r.statusCode, r.body.slice(0, 300)).toBeLessThan(300);
  return (r.body ? r.json() : null) as T;
}
const refused = (r: Awaited<ReturnType<typeof call>>) => [r.statusCode, r.json().error];

async function owner() {
  const me = await h.as('rider');
  await ok(
    await call('PUT', '/business', me, { name: 'کافه‌ی آزمایشی', contactPhone: '09121112233' }),
  );
  const { business } = await ok<{ business: { id: string } }>(await call('GET', '/business', me));
  await ok(
    await call('POST', `/admin/businesses/${business.id}/status`, editor, { status: 'approved' }),
  );
  return { me, id: business.id };
}
async function newPlace(businessId: string | null, categoryKey = 'repair', name = 'مکان آزمایشی') {
  const p = await ok<{ id: string }>(
    await call('POST', '/admin/places', editor, { categoryKey, name, ...AT }),
  );
  places.push(p.id);
  await h.deps.prisma.place.update({ where: { id: p.id }, data: { businessId } });
  return p.id;
}
const PACKAGE = { name: 'هفتگی', days: 7, priceToman: 500_000, active: true };
async function newPackage(over: object = {}) {
  const p = await ok<{ id: string }>(
    await call('POST', '/admin/sponsorship/packages', editor, { ...PACKAGE, ...over }),
  );
  packages.push(p.id);
  return p.id;
}
let packageId: string;
const draft = (me: Headers, placeId: string, over: object = {}) =>
  call('POST', '/business/campaigns', me, {
    placeId,
    packageId,
    label: 'صبحانه از ۶ صبح',
    startsOn: today,
    ...over,
  });
const mine = async (me: Headers) => ok<MySponsorship>(await call('GET', '/business/campaigns', me));
const one = async (me: Headers, id: string) => (await mine(me)).campaigns.find((c) => c.id === id)!;
const pay = (me: Headers, id: string) => call('POST', `/business/campaigns/${id}/pay`, me);
async function paid(me: Headers, placeId: string, over: object = {}) {
  const { id } = await ok<{ id: string }>(await draft(me, placeId, over));
  const p = await ok<{ id: string; url: string }>(await pay(me, id));
  await ok(
    await call('POST', `/business/payments/${p.id}/confirm`, me, { result: { Status: 'OK' } }),
  );
  return id;
}
const act = (id: string, action: string, reason?: string, who = editor) =>
  call('POST', `/admin/campaigns/${id}/action`, who, { action, ...(reason && { reason }) });
async function running(me: Headers, placeId: string, over: object = {}) {
  const id = await paid(me, placeId, over);
  await ok(await act(id, 'approve'));
  return id;
}
const live = async () => ok<SponsoredPlace[]>(await call('GET', '/sponsored-places', rider));
const isLive = async (placeId: string) => (await live()).some((s) => s.placeId === placeId);
const setLimits = async (over: object) =>
  ok(
    await call('PUT', '/admin/limits', editor, { ...DEFAULT_LIMITS, maxPerRegion: 1000, ...over }),
  );
const day = (d: string) => new Date(d);

beforeAll(async () => {
  h = await harness({ PAYMENT_PROVIDER: 'mock' });
  [editor, moderator, rider] = [await h.as('editor'), await h.as('moderator'), await h.as('rider')];
  await setLimits({});
  packageId = await newPackage();
});
afterEach(() => setLimits({}));
afterAll(async () => {
  const { prisma } = h.deps;
  await prisma.limits.deleteMany();
  await prisma.sponsorshipCampaign.deleteMany({
    where: { OR: [{ packageId: { in: packages } }, { placeId: { in: places } }] },
  });
  await prisma.sponsorshipPackage.deleteMany({ where: { id: { in: packages } } });
  await prisma.place.deleteMany({ where: { id: { in: places } } });
  await h.close();
});

describe('packages', () => {
  it('the three launch packages are there', async () => {
    const all = await ok<AdminSponsorship>(await call('GET', '/admin/sponsorship', editor));
    expect(all.packages.filter((p) => p.launch).map((p) => [p.days, p.priceToman])).toEqual([
      [7, 149_000],
      [30, 490_000],
      [90, 1_190_000],
    ]);
  });

  it('are made and changed by editors; an inactive one is not for sale', async () => {
    expect(refused(await call('POST', '/admin/sponsorship/packages', moderator, PACKAGE))[0]).toBe(
      403,
    );
    expect(
      (await call('POST', '/admin/sponsorship/packages', editor, { ...PACKAGE, days: 0 }))
        .statusCode,
    ).toBe(400);
    const id = await newPackage({ name: 'ماهانه' });
    const { me, id: b } = await owner();
    const place = await newPlace(b);
    expect((await mine(me)).packages.map((p) => p.id)).toContain(id);
    await ok(
      await call('PUT', `/admin/sponsorship/packages/${id}`, editor, { ...PACKAGE, active: false }),
    );
    expect((await mine(me)).packages.map((p) => p.id)).not.toContain(id);
    expect(refused(await draft(me, place, { packageId: id }))).toEqual([409, 'package_gone']);
    const all = await ok<AdminSponsorship>(await call('GET', '/admin/sponsorship', editor));
    expect(all.packages.find((p) => p.id === id)).toMatchObject({ active: false });
    expect(all.payment).toBe('mock');
  });
});

describe('a campaign', () => {
  it('goes from draft over payment and review to the mark, and the price it was bought for stays', async () => {
    const { me, id: b } = await owner();
    const place = await newPlace(b);
    const own = await newPackage({ name: 'ده‌روزه', days: 10, priceToman: 900_000 });
    const { id } = await ok<{ id: string }>(await draft(me, place, { packageId: own }));
    await ok(
      await call('PUT', `/admin/sponsorship/packages/${own}`, editor, {
        ...PACKAGE,
        priceToman: 1_000,
      }),
    );
    expect(await one(me, id)).toMatchObject({
      status: 'draft',
      packageName: 'ده‌روزه',
      priceToman: 900_000,
      endsOn: date(9),
      paid: null,
    });
    // nobody can wave it through before it is paid
    expect(refused(await act(id, 'approve'))).toEqual([409, 'wrong_status']);

    const p = await ok<{ id: string; url: string }>(await pay(me, id));
    expect(p.url).toBe(`/business/pay/${p.id}`);
    expect(await ok<Payment>(await call('GET', `/business/payments/${p.id}`, me))).toMatchObject({
      amountToman: 900_000,
      sample: true,
      status: 'pending',
    });
    const confirm = (Status: string) =>
      call('POST', `/business/payments/${p.id}/confirm`, me, { result: { Status } });
    expect(await ok(await confirm('OK'))).toMatchObject({ status: 'paid' });
    expect(await ok(await confirm('OK'))).toMatchObject({ status: 'paid' }); // the page was reloaded
    expect(await one(me, id)).toMatchObject({ status: 'pending_review', paid: { sample: true } });
    expect(await isLive(place)).toBe(false);

    expect((await act(id, 'approve', undefined, moderator)).statusCode).toBe(403);
    await ok(await act(id, 'approve'));
    expect(await one(me, id)).toMatchObject({ status: 'active' });
    expect((await live()).find((s) => s.placeId === place)).toEqual({
      placeId: place,
      label: 'صبحانه از ۶ صبح',
      endsOn: date(9),
      maxPerAnswer: 3,
      maxInTop3: 1,
    });
  });

  it('a bank that does not answer leaves the payment open, to be asked again', async () => {
    const { me, id: b } = await owner();
    const { id } = await ok<{ id: string }>(await draft(me, await newPlace(b)));
    const { payment } = h.deps.providers;
    const broken = new ProviderError('zarinpal', 'no answer', true);
    vi.spyOn(payment, 'start').mockRejectedValueOnce(broken);
    expect(refused(await pay(me, id))).toEqual([502, 'payment_unreachable']);
    const p = await ok<{ id: string }>(await pay(me, id));
    const confirm = () =>
      call('POST', `/business/payments/${p.id}/confirm`, me, { result: { Status: 'OK' } });
    vi.spyOn(payment, 'verify').mockRejectedValueOnce(broken);
    expect(refused(await confirm())).toEqual([502, 'payment_unclear']);
    expect(await ok(await confirm())).toMatchObject({ status: 'paid' });
  });

  it('is only for a place of an approved business, never a hospital, and starts soon', async () => {
    const { me, id: b } = await owner();
    const other = await newPlace(null);
    expect(refused(await draft(me, other))).toEqual([403, 'not_your_place']);
    expect(refused(await draft(me, await newPlace(b, 'hospital')))).toEqual([
      400,
      'emergency_place',
    ]);
    const place = await newPlace(b);
    expect(refused(await draft(me, place, { startsOn: date(-1) }))).toEqual([400, 'bad_start_day']);
    expect(refused(await draft(me, place, { startsOn: date(91) }))).toEqual([400, 'bad_start_day']);
    expect((await draft(editor, place)).statusCode).toBe(403);
    const id = await running(me, place);
    expect(await isLive(place)).toBe(true);
    await h.deps.prisma.businessAccount.update({ where: { id: b }, data: { status: 'suspended' } });
    expect(await isLive(place)).toBe(false);
    expect(refused(await pay(me, id))).toEqual([403, 'business_suspended']);
  });

  it('a payment that was broken off leaves the draft, which can be paid again or thrown away', async () => {
    const { me, id: b } = await owner();
    const { id } = await ok<{ id: string }>(await draft(me, await newPlace(b)));
    const first = await ok<{ id: string }>(await pay(me, id));
    const second = await ok<{ id: string }>(await pay(me, id));
    const confirm = (p: { id: string }, Status: string, who = me) =>
      call('POST', `/business/payments/${p.id}/confirm`, who, { result: { Status } });
    expect((await confirm(first, 'OK', (await owner()).me)).statusCode).toBe(404);
    expect(await ok(await confirm(first, 'NOK'))).toMatchObject({ status: 'failed' });
    expect(await one(me, id)).toMatchObject({ status: 'draft' });
    await ok(await confirm(second, 'OK'));
    // the first window is still open somewhere: nothing is paid twice
    expect(await ok(await confirm(first, 'OK'))).toMatchObject({ status: 'failed' });
    expect(refused(await call('DELETE', `/business/campaigns/${id}`, me))).toEqual([
      409,
      'wrong_status',
    ]);
    const { id: thrown } = await ok<{ id: string }>(await draft(me, await newPlace(b)));
    await ok(await call('DELETE', `/business/campaigns/${thrown}`, me));
    expect(await one(me, thrown)).toBeUndefined();
  });

  it('the days of the review and of a pause are not lost', async () => {
    const { me, id: b } = await owner();
    const { prisma } = h.deps;
    const place = await newPlace(b);
    const id = await paid(me, place);
    await prisma.sponsorshipCampaign.update({
      where: { id },
      data: { startsOn: day(date(-2)), endsOn: day(date(4)) },
    });
    await ok(await act(id, 'approve'));
    expect(await one(me, id)).toMatchObject({ startsOn: today, endsOn: date(6) });

    expect((await act(id, 'pause')).statusCode).toBe(400); // the owner has to know why
    await ok(await act(id, 'pause', 'شماره‌ی تلفن جواب نمی‌دهد.'));
    expect(await one(me, id)).toMatchObject({
      status: 'paused',
      reason: 'شماره‌ی تلفن جواب نمی‌دهد.',
    });
    expect(await isLive(place)).toBe(false);
    await prisma.sponsorshipCampaign.update({
      where: { id },
      data: { startsOn: day(date(-9)), pausedOn: day(date(-5)), endsOn: day(date(-3)) },
    });
    await ok(await act(id, 'resume'));
    // paused with 3 days left (the day of the pause counts): today, tomorrow, the day after
    expect(await one(me, id)).toMatchObject({ status: 'active', endsOn: date(2), reason: null });
    expect(await isLive(place)).toBe(true);
    await ok(await act(id, 'stop', 'مغازه بسته شده است.'));
    expect(await one(me, id)).toMatchObject({ status: 'ended' });
    expect(await isLive(place)).toBe(false);
  });

  it('is over after its last day, and one place has one at a time', async () => {
    const { me, id: b } = await owner();
    const place = await newPlace(b);
    const id = await running(me, place);
    const { id: next } = await ok<{ id: string }>(await draft(me, place));
    expect(refused(await pay(me, next))).toEqual([409, 'already_sponsored']);
    // staff can't put a second mark on it either
    const byHand = { label: 'دستی', startsOn: today, endsOn: today };
    expect(
      refused(await call('PUT', `/admin/places/${place}/sponsorship`, editor, byHand)),
    ).toEqual([409, 'already_sponsored']);
    // the week after is free
    await paid(me, place, { startsOn: date(7) });
    await h.deps.prisma.sponsorshipCampaign.update({
      where: { id },
      data: { startsOn: day(date(-7)), endsOn: day(date(-1)) },
    });
    expect(await one(me, id)).toMatchObject({ status: 'ended' });
    expect(refused(await act(id, 'pause', 'دیر شده'))).toEqual([409, 'wrong_status']);
    const list = await ok<{ items: AdminCampaign[] }>(
      await call('GET', `/admin/campaigns?id=${id}&status=ended`, editor),
    );
    expect(list.items).toHaveLength(1);
    expect((await pay(me, next)).statusCode).toBe(200);
  });

  it('a rejected one says why and is in the audit log and the revenue', async () => {
    const { me, id: b } = await owner();
    const before = await ok<AdminSponsorship>(await call('GET', '/admin/sponsorship', editor));
    const id = await paid(me, await newPlace(b));
    await ok(await act(id, 'reject', 'متن کنار نشان درست نیست.'));
    expect(await one(me, id)).toMatchObject({
      status: 'rejected',
      reason: 'متن کنار نشان درست نیست.',
    });
    const { items } = await ok<{ items: AdminCampaign[] }>(
      await call('GET', `/admin/campaigns?id=${id}`, editor),
    );
    expect(items[0]).toMatchObject({
      priceToman: 500_000,
      paid: { sample: true },
      business: { id: b },
    });
    const { revenue } = await ok<AdminSponsorship>(await call('GET', '/admin/sponsorship', editor));
    expect(revenue.toman).toBe(before.revenue.toman); // the mock is not money
    expect(revenue.sampleToman).toBe(before.revenue.sampleToman); // it goes back
    const log = await h.deps.prisma.auditLog.findFirst({ where: { entityId: id } });
    expect(log).toMatchObject({ action: 'campaign.decide', after: { status: 'rejected' } });
  });

  it('changes nothing about the place or its rank', async () => {
    const { me, id: b } = await owner();
    const [first, last] = [
      await newPlace(null, 'attraction', 'الف'),
      await newPlace(b, 'attraction', 'ی'),
    ];
    const bbox = [AT.lon - 0.01, AT.lat - 0.01, AT.lon + 0.01, AT.lat + 0.01].join();
    const list = async () =>
      ok<{ id: string; sponsored: unknown }[]>(
        await call('GET', `/places?bbox=${bbox}&category=attraction`),
      );
    const before = await list();
    expect(before.map((p) => p.id)).toEqual([first, last]);
    await running(me, last);
    const after = await list();
    expect(after[1]!.sponsored).not.toBeNull();
    expect(after.map((p) => ({ ...p, sponsored: null }))).toEqual(before);
  });
});

describe('money back', () => {
  const REFUND = 'payment.refund';
  const paymentOf = (id: string) =>
    h.deps.prisma.sponsorshipPayment.findFirstOrThrow({
      where: { campaignId: id, status: 'paid' },
    });
  const run = async (paymentId: string, payment: PaymentProvider = h.deps.providers.payment) =>
    refundJob(h.deps.prisma, payment)({ payment: paymentId });
  const rejected = async () => {
    const { me, id: b } = await owner();
    const id = await paid(me, await newPlace(b));
    await ok(await act(id, 'reject', 'متن کنار نشان درست نیست.'));
    return { me, id, payment: await paymentOf(id) };
  };
  const failing = (e: Error): PaymentProvider => ({
    ...h.deps.providers.payment,
    refund: async () => {
      throw e;
    },
  });

  it('a rejected campaign is paid back in full, once, by itself', async () => {
    const { me, id, payment } = await rejected();
    expect(payment.refund).toBe('due');
    const jobs = await h.deps.prisma.job.findMany({ where: { kind: REFUND } });
    expect(jobs.filter((j) => JSON.stringify(j.payload).includes(payment.id))).toHaveLength(1);
    expect((await one(me, id)).paid).toMatchObject({ refund: 'due' });
    let calls = 0;
    const counting: PaymentProvider = {
      ...h.deps.providers.payment,
      refund: async (p) => {
        calls++;
        expect(p).toEqual({ receipt: payment.receipt, amountToman: 500_000 });
        return { reference: 'r1' };
      },
    };
    await run(payment.id, counting);
    await run(payment.id, counting);
    expect(calls).toBe(1);
    expect((await one(me, id)).paid).toMatchObject({ refund: 'done' });
  });

  it('is tried again only when nothing was sent; otherwise staff look', async () => {
    const a = await rejected();
    await expect(run(a.payment.id, failing(new RefundNotSent('x')))).rejects.toThrow();
    expect((await paymentOf(a.id)).refund).toBe('due');
    await run(a.payment.id, failing(new Error('connection lost')));
    expect((await paymentOf(a.id)).refund).toBe('check');
    await run(a.payment.id); // never twice by itself
    expect((await paymentOf(a.id)).refund).toBe('check');
    const byHand = (who: Headers) =>
      call('POST', `/admin/campaigns/${a.id}/refund`, who, { reference: 'پنل ۱۲۳' });
    expect((await byHand(moderator)).statusCode).toBe(403);
    await ok(await byHand(editor));
    expect(await paymentOf(a.id)).toMatchObject({ refund: 'done', refundReference: 'پنل ۱۲۳' });
    expect(refused(await byHand(editor))).toEqual([409, 'nothing_to_refund']);
    const log = await h.deps.prisma.auditLog.findMany({ where: { entityId: a.id } });
    expect(log.map((l) => l.action)).toContain('campaign.refund');
  });

  it('a job that died in the middle is not sent a second time', async () => {
    const { payment, id } = await rejected();
    await h.deps.prisma.sponsorshipPayment.update({
      where: { id: payment.id },
      data: { refund: 'sending' },
    });
    await run(payment.id);
    expect((await paymentOf(id)).refund).toBe('check');
  });

  it('staff ending a campaign gives nothing back, and says why in the log', async () => {
    const { me, id: b } = await owner();
    const id = await running(me, await newPlace(b));
    await ok(await act(id, 'stop', 'تبلیغ دروغ'));
    expect((await paymentOf(id)).refund).toBeNull();
    expect(await one(me, id)).toMatchObject({ status: 'ended', creditDays: 0 });
    const log = await h.deps.prisma.auditLog.findFirst({
      where: { entityId: id },
      orderBy: { at: 'desc' },
    });
    expect(log).toMatchObject({ after: { status: 'ended', reason: 'تبلیغ دروغ' } });
  });
});

describe('a payer who never comes back', () => {
  it('is asked for at the provider', async () => {
    const { me, id: b } = await owner();
    const { id } = await ok<{ id: string }>(await draft(me, await newPlace(b)));
    const p = await ok<{ id: string }>(await pay(me, id));
    const jobs = await h.deps.prisma.job.findMany({ where: { kind: 'payment.check' } });
    const job = jobs.find((j) => JSON.stringify(j.payload).includes(p.id))!;
    expect(job.runAfter.getTime()).toBeGreaterThan(Date.now() + 10 * 60_000);
    const real: PaymentProvider = {
      ...h.deps.providers.payment,
      name: 'mock',
      verify: async ({ result }) => (result === null ? { receipt: '201' } : null),
    };
    await checkPaymentJob(h.deps.prisma, real)({ payment: p.id });
    expect(await one(me, id)).toMatchObject({ status: 'pending_review' });
    await checkPaymentJob(h.deps.prisma, real)({ payment: p.id }); // no harm
    expect(await one(me, id)).toMatchObject({ status: 'pending_review' });
  });
});

describe('the owner stops early', () => {
  const inAYear = jalaliYearLater(today);
  const own = (who: Headers, id: string, action: string) =>
    call('POST', `/business/campaigns/${id}/action`, who, { action });

  it('pauses and goes on without losing whole days, but wins none either', async () => {
    const { me, id: b } = await owner();
    const place = await newPlace(b);
    const id = await running(me, place); // 7 days, from today
    await ok(await own(me, id, 'pause'));
    expect(await one(me, id)).toMatchObject({ status: 'paused', pausedByOwner: true });
    expect(await isLive(place)).toBe(false);
    // not something staff wave through
    expect(refused(await act(id, 'resume'))).toEqual([409, 'paused_by_owner']);
    await ok(await own(me, id, 'resume'));
    expect(await one(me, id)).toMatchObject({ status: 'active', endsOn: date(6) });

    await ok(await own(me, id, 'pause'));
    await h.deps.prisma.sponsorshipCampaign.update({
      where: { id },
      data: { startsOn: day(date(-4)), pausedOn: day(date(-3)), endsOn: day(date(2)) },
    });
    await ok(await own(me, id, 'resume')); // 5 whole days were left
    expect(await one(me, id)).toMatchObject({ status: 'active', endsOn: date(4) });
  });

  it('cannot lift a pause of staff', async () => {
    const { me, id: b } = await owner();
    const id = await running(me, await newPlace(b));
    await ok(await act(id, 'pause', 'تلفن جواب نمی‌دهد'));
    expect(refused(await own(me, id, 'resume'))).toEqual([409, 'paused_by_staff']);
    expect(refused(await own((await owner()).me, id, 'stop'))).toEqual([404, 'not_found']);
  });

  it('gets no money but the days, for one more campaign', async () => {
    const { me, id: b } = await owner();
    const [place, other] = [await newPlace(b), await newPlace(b)];
    const id = await running(me, place);
    await ok(await own(me, id, 'stop'));
    expect(await one(me, id)).toMatchObject({
      status: 'ended',
      creditDays: 6,
      creditExpiresOn: inAYear,
    }); // today is used
    expect(
      (await h.deps.prisma.sponsorshipPayment.findFirst({ where: { campaignId: id } }))!.refund,
    ).toBeNull();
    const again = () =>
      call('POST', `/business/campaigns/${id}/credit`, me, {
        placeId: other,
        label: 'دوباره',
        startsOn: date(1),
      });
    const { id: next } = await ok<{ id: string }>(await again());
    expect(await one(me, next)).toMatchObject({
      status: 'pending_review',
      priceToman: 0,
      days: 6,
      startsOn: date(1),
      endsOn: date(6),
      paid: null,
      fromCredit: true,
    });
    expect((await one(me, id)).creditDays).toBe(0);
    expect(refused(await again())).toEqual([409, 'no_credit']);
    // staff say no: the days are back, there is no money to give back
    await ok(await act(next, 'reject', 'متن درست نیست'));
    expect(await one(me, id)).toMatchObject({ creditDays: 6, creditExpiresOn: inAYear });
  });

  it('has twelve months for them, and no more by using and stopping again', async () => {
    const { me, id: b } = await owner();
    const place = await newPlace(b);
    const id = await running(me, place);
    await ok(await own(me, id, 'stop'));
    const again = () =>
      call('POST', `/business/campaigns/${id}/credit`, me, {
        placeId: place,
        label: 'دوباره',
        startsOn: date(1),
      });
    const lastDay = (on: string) =>
      h.deps.prisma.sponsorshipCampaign.update({
        where: { id },
        data: { creditExpiresOn: day(on) },
      });
    await lastDay(date(-1));
    expect(await one(me, id)).toMatchObject({
      creditDays: 0,
      creditExpired: true,
      creditExpiresOn: date(-1),
    });
    expect(refused(await again())).toEqual([409, 'credit_expired']);

    await lastDay(today); // the last day still counts
    const { id: next } = await ok<{ id: string }>(await again());
    await ok(await own(me, next, 'stop'));
    expect(await one(me, next)).toMatchObject({
      creditDays: 6,
      creditExpired: false,
      creditExpiresOn: today,
    });
  });

  it('before it started or was reviewed all days stay', async () => {
    const { me, id: b } = await owner();
    const id = await paid(me, await newPlace(b), { startsOn: date(5) });
    await ok(await own(me, id, 'stop'));
    expect(await one(me, id)).toMatchObject({ status: 'ended', creditDays: 7 });
  });
});

describe('caps', () => {
  it('a place over the cap per answer is an ordinary result', async () => {
    const { me, id: b } = await owner();
    const ids = [await newPlace(b, 'fuel'), await newPlace(b, 'fuel'), await newPlace(b, 'fuel')];
    for (const p of ids) await running(me, p);
    const bbox = [AT.lon - 0.01, AT.lat - 0.01, AT.lon + 0.01, AT.lat + 0.01].join();
    const marked = async () => {
      const list = await ok<{ id: string; sponsored: unknown }[]>(
        await call('GET', `/places?bbox=${bbox}&category=fuel`),
      );
      const map = await ok<{ places: { id: string; sponsored: boolean }[] }>(
        await call('GET', `/map/places?bbox=${bbox}&category=fuel`),
      );
      expect(list).toHaveLength(3);
      const count = (l: { sponsored: unknown }[]) => l.filter((p) => p.sponsored).length;
      return { map: count(map.places), list: count(list) };
    };
    // a list has first results, a map has none
    expect(await marked()).toEqual({ map: 3, list: 1 });
    await setLimits({ maxInTop3: 3 });
    expect(await marked()).toEqual({ map: 3, list: 3 });
    await setLimits({ maxPerAnswer: 1, maxInTop3: 3 });
    expect(await marked()).toEqual({ map: 1, list: 1 });
    expect((await live())[0]).toMatchObject({ maxPerAnswer: 1, maxInTop3: 3 });
  });

  it('a full region takes no more campaigns', async () => {
    const { me, id: b } = await owner();
    const { id } = await ok<{ id: string }>(await draft(me, await newPlace(b)));
    const place = await newPlace(b);
    const waiting = await paid(me, place);
    await setLimits({ maxPerRegion: 0 });
    expect(refused(await pay(me, id))).toEqual([409, 'region_full']);
    expect(refused(await act(waiting, 'approve'))).toEqual([409, 'region_full']);
    expect(
      refused(
        await call('PUT', `/admin/places/${await newPlace(null)}/sponsorship`, editor, {
          label: 'دستی',
          startsOn: today,
          endsOn: today,
        }),
      ),
    ).toEqual([409, 'region_full']);
    expect((await call('PUT', '/admin/limits', moderator, DEFAULT_LIMITS)).statusCode).toBe(403);
  });
});

describe('numbers for the owner', () => {
  it('are totals per day, only of a place somebody looks after, and only for its owner', async () => {
    const { me, id: b } = await owner();
    const [place, free] = [await newPlace(b), await newPlace(null)];
    const event = (id: string, name: string, who = rider) =>
      call('POST', `/places/${id}/events`, who, { event: name });
    for (const e of ['open', 'open', 'call', 'direction']) await ok(await event(place, e));
    await ok(await event(place, 'open', moderator)); // staff are no visitors
    await ok(await event(free, 'open'));
    expect(await h.deps.prisma.businessDailyStat.count({ where: { placeId: free } })).toBe(0);

    const id = await running(me, place);
    const sponsored = (name: string, who: Headers) =>
      call('POST', '/sponsored-places/events', who, { event: name, ids: [place] });
    const other = await h.as('rider');
    await ok(await sponsored('view', other));
    await ok(await sponsored('click', other));

    const stats = await ok<PlaceStats>(await call('GET', `/business/places/${place}/stats`, me));
    expect(stats).toHaveLength(30);
    expect(stats.at(-1)).toEqual({ day: today, views: 1, opens: 2, calls: 1, directions: 1 });
    expect(stats[0]).toEqual({ day: date(-29), views: 0, opens: 0, calls: 0, directions: 0 });
    expect(await one(me, id)).toMatchObject({ views: 1, opens: 2, calls: 1, directions: 1 });
    expect(
      refused(await call('GET', `/business/places/${place}/stats`, (await owner()).me)),
    ).toEqual([403, 'not_your_place']);
  });
});

describe('deleting the account of the owner', () => {
  it('ends the campaigns and keeps the money side without the person', async () => {
    const { me, id: b } = await owner();
    const place = await newPlace(b);
    const id = await running(me, place);
    const { id: d } = await ok<{ id: string }>(await draft(me, place));
    const { userId } = await h.deps.prisma.businessMember.findFirstOrThrow({
      where: { businessId: b },
    });
    expect(await deleteAccount(h.deps.prisma, userId)).toBe('deleted');
    expect(await isLive(place)).toBe(false);
    const left = await h.deps.prisma.sponsorshipCampaign.findUniqueOrThrow({
      where: { id },
      include: { payments: true },
    });
    expect(left).toMatchObject({
      status: 'ended',
      businessId: null,
      label: '',
      priceToman: 500_000,
    });
    expect(left.payments).toMatchObject([{ status: 'paid', amountToman: 500_000 }]);
    expect(await h.deps.prisma.sponsorshipCampaign.count({ where: { id: d } })).toBe(0);
    const log = await h.deps.prisma.auditLog.findMany({ where: { entityId: id } });
    expect(log.every((l) => l.before === null && l.after === null)).toBe(true);
  });
});

describe('without a payment provider', () => {
  it('nothing can be paid', async () => {
    const { me, id: b } = await owner();
    const { id } = await ok<{ id: string }>(await draft(me, await newPlace(b)));
    const closed = await harness({ PAYMENT_PROVIDER: 'none' });
    try {
      const r = await closed.app.inject({
        method: 'POST',
        url: `/business/campaigns/${id}/pay`,
        headers: me,
      });
      expect([r.statusCode, r.json().error]).toEqual([409, 'payment_off']);
    } finally {
      await closed.close();
    }
  });
});
