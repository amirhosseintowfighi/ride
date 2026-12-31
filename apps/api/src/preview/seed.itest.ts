/** M9: the sample data of the test server for phones. */
import type { SavedTrip, SponsoredPlace, TripSummary, UserMotorcycle } from '@ride/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { deleteAccount } from '../account/delete';
import { harness } from '../test/harness';
import { DEMO_PHONE } from './demo';
import { SAMPLE_PLACE_ID, seedDemoAccount, seedSamplePlace } from './seed';

let h: Awaited<ReturnType<typeof harness>>;
const seed = async () => {
  await seedSamplePlace(h.deps.prisma);
  return seedDemoAccount(h.app, h.deps.prisma);
};
const clean = async () => {
  const { prisma } = h.deps;
  const user = await prisma.user.findUnique({ where: { phoneE164: DEMO_PHONE } });
  if (user) await deleteAccount(prisma, user.id);
  await prisma.sponsorshipCampaign.deleteMany({ where: { placeId: SAMPLE_PLACE_ID } });
  await prisma.place.deleteMany({ where: { id: SAMPLE_PLACE_ID } });
};
// not by a code: a number gets one a minute
const signedIn = async () => {
  const user = await h.deps.prisma.user.findUniqueOrThrow({ where: { phoneE164: DEMO_PHONE } });
  return { authorization: `Bearer ${h.app.jwt.sign({ sub: user.id, role: user.role })}` };
};

beforeAll(async () => {
  h = await harness({ PAYMENT_PROVIDER: 'mock' });
  await clean();
});
afterAll(async () => {
  await clean();
  await h.close();
});

it('the demo account has a bike and trips; a second run adds nothing', async () => {
  expect(await seed()).toBe('made');
  expect(await seed()).toBe('kept');
  const headers = await signedIn();
  const get = async <T>(url: string) => (await h.app.inject({ url, headers })).json() as T;
  expect(await get<UserMotorcycle[]>('/me/motorcycles')).toHaveLength(1);
  const trips = await get<TripSummary[]>('/trips');
  expect(trips).toHaveLength(2);
  for (const t of trips) {
    expect(t.title).toContain('نمایشی');
    const { plan } = await get<SavedTrip>(`/trips/${t.id}`);
    expect(plan.warnings).toContain('mock_geometry');
    expect(plan.fuel).not.toBeNull();
  }
  // whom to ask for help is a real person's number, so only the rider can fill it in
  expect(await get('/me')).toMatchObject({ weightKg: 80, emergencyContacts: [] });
});

it('one sponsored place, with «نمایشی» in its name and never verified', async () => {
  const headers = await signedIn();
  const all = (await h.app.inject({ url: '/sponsored-places', headers })).json<SponsoredPlace[]>();
  expect(all.filter((s) => s.placeId === SAMPLE_PLACE_ID)).toHaveLength(1);
  const p = await h.deps.prisma.place.findUniqueOrThrow({ where: { id: SAMPLE_PLACE_ID } });
  expect(p).toMatchObject({ source: 'seed', verified: false, phone: null });
  expect(p.name).toContain('نمایشی');
});

it('after the account was deleted in the app, the next start makes a new one', async () => {
  const { id } = await h.deps.prisma.user.findUniqueOrThrow({ where: { phoneE164: DEMO_PHONE } });
  await deleteAccount(h.deps.prisma, id);
  expect(await seed()).toBe('made');
  expect((await h.app.inject({ url: '/trips', headers: await signedIn() })).json()).toHaveLength(2);
});

it('refuses production', async () => {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  await expect(seedSamplePlace(h.deps.prisma)).rejects.toThrow(/development-only/);
  process.env.NODE_ENV = before;
});
