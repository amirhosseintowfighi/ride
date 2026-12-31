import { randomUUID } from 'node:crypto';
import { tehranDay } from '@ride/shared';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '../db/client';
import { assertNotProduction } from '../lib/devGuard';
import { decideCampaign, lockCampaign } from '../sponsorship/repo';

/** Sample data of the test server for phones (D-070). Everything made up has «نمایشی» in its name. */
export const DEMO_PHONE = '+989000000000';
export const SAMPLE_PLACE_ID = '00000000-0000-4000-8000-00000000d070';

/** In fields between Fuman and Masuleh. Before the pack is built, so that the pack has it. */
export async function seedSamplePlace(prisma: PrismaClient): Promise<void> {
  assertNotProduction('preview data', process.env.NODE_ENV);
  await prisma.$executeRaw`
    INSERT INTO "Place" (id, "categoryKey", name, point, source, "createdAt", "updatedAt")
    VALUES (${SAMPLE_PLACE_ID}::uuid, 'restaurant', 'کافه‌ی نمایشی رکاب',
            ST_SetSRID(ST_MakePoint(49.245, 37.205), 4326), 'seed', now(), now())
    ON CONFLICT (id) DO NOTHING`;
}

const RASHT = { lat: 37.2698, lon: 49.5895 };
const FUMAN = { lat: 37.2273, lon: 49.3142 };
const MASULEH = { lat: 37.1551, lon: 48.99 };
const ANZALI = { lat: 37.4716, lon: 49.4686 };
const TRIPS = [
  { title: 'سفر نمایشی: رشت تا ماسوله', waypoints: [RASHT, FUMAN, MASULEH] },
  { title: 'سفر نمایشی: رشت تا بندر انزلی', waypoints: [RASHT, ANZALI] },
];

/** Through the API itself, like a rider would do it. `kept`: it is there already. */
export async function seedDemoAccount(
  app: FastifyInstance,
  prisma: PrismaClient,
): Promise<'made' | 'kept'> {
  assertNotProduction('preview data', process.env.NODE_ENV);
  if (await prisma.user.findUnique({ where: { phoneE164: DEMO_PHONE } })) return 'kept';
  const user = await prisma.user.create({
    data: { phoneE164: DEMO_PHONE, displayName: 'راکب نمایشی', weightKg: 80 },
  });
  const headers = { authorization: `Bearer ${app.jwt.sign({ sub: user.id, role: user.role })}` };
  const call = async <T>(method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
    const r = await app.inject({ method, url, headers, ...(payload && { payload }) });
    if (r.statusCode >= 300) throw new Error(`${method} ${url}: ${r.statusCode} ${r.body}`);
    return (r.body ? r.json() : null) as T;
  };
  try {
    const model = await prisma.motorcycleModel.findFirstOrThrow({
      where: { make: 'BMW', model: 'R 1250 GS' },
    });
    const bike = await call<{ id: string }>('POST', '/me/motorcycles', { modelId: model.id });
    for (const { title, waypoints } of TRIPS) {
      const { planId } = await call<{ planId: string }>('POST', '/trips/plan', {
        waypoints,
        bikeId: bike.id,
      });
      await call('PUT', `/trips/${randomUUID()}`, { planId, title });
    }
    await sponsor(prisma, user.id, call);
  } catch (e) {
    await prisma.user.delete({ where: { id: user.id } }); // half an account would stay for good
    throw e;
  }
  return 'made';
}

/** The account also owns the sample place and has paid for its mark, on the test payment page. */
async function sponsor(
  prisma: PrismaClient,
  userId: string,
  call: <T>(method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => Promise<T>,
) {
  await call('PUT', '/business', { name: 'کسب‌وکار نمایشی', contactPhone: DEMO_PHONE });
  const { business } = await call<{ business: { id: string } }>('GET', '/business');
  // what staff would decide in the admin
  await prisma.businessAccount.update({
    where: { id: business.id },
    data: { status: 'approved', places: { connect: { id: SAMPLE_PLACE_ID } } },
  });
  const { packages } = await call<{ packages: { id: string; days: number }[] }>(
    'GET',
    '/business/campaigns',
  );
  const longest = packages.toSorted((a, b) => b.days - a.days)[0];
  if (!longest) return;
  const { id } = await call<{ id: string }>('POST', '/business/campaigns', {
    placeId: SAMPLE_PLACE_ID,
    packageId: longest.id,
    label: 'نمونه‌ی نشان سپانسری',
    startsOn: tehranDay(Date.now()),
  });
  const pay = await call<{ id: string }>('POST', `/business/campaigns/${id}/pay`);
  await call('POST', `/business/payments/${pay.id}/confirm`, { result: { Status: 'OK' } });
  await prisma.$transaction(async (tx) => {
    const campaign = await lockCampaign(tx, id);
    await decideCampaign(tx, campaign!, 'approve', null, userId);
  });
}
