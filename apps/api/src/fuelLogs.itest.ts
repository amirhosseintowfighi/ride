import { randomUUID } from 'node:crypto';
import { fuelLogsSchema, type FuelLogBody } from '@ride/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { harness } from './test/harness';

type H = Awaited<ReturnType<typeof harness>>;
let h: H;
let rider: { authorization: string };
let stranger: { authorization: string };
let bikeId: string;

const url = (id = '') => `/me/motorcycles/${bikeId}/fuel-logs${id && `/${id}`}`;
const day = (d: number) => new Date(Date.UTC(2026, 4, d)).toISOString();
const put = (body: Partial<FuelLogBody>, id: string = randomUUID(), headers = rider) =>
  h.app.inject({
    method: 'PUT',
    url: url(id),
    headers,
    payload: { liters: 8, odometerKm: 1000, fullTank: true, at: day(1), ...body },
  });
const ok = (r: Awaited<ReturnType<typeof put>>) => {
  expect(r.statusCode, r.body).toBe(200);
  return fuelLogsSchema.parse(r.json());
};
const list = async () => ok(await h.app.inject({ method: 'GET', url: url(), headers: rider }));

beforeAll(async () => {
  h = await harness();
  stranger = await h.as('rider');
});
afterAll(() => h.close());
beforeEach(async () => {
  rider = await h.as('rider');
  const model = await h.deps.prisma.motorcycleModel.findFirstOrThrow({
    where: { source: 'seed', model: 'R 1250 GS' },
  });
  const r = await h.app.inject({
    method: 'POST',
    url: '/me/motorcycles',
    headers: rider,
    payload: { modelId: model.id, odometerKm: 900 },
  });
  bikeId = r.json().id;
});

describe('fill-ups', () => {
  it('a new bike is not calibrated and brings the numbers the phone needs', async () => {
    const { bike, logs } = await list();
    expect(logs).toEqual([]);
    expect(bike.calibration).toEqual({ factor: 1, n: 0, km: 0, spread: null, calibrated: false });
    expect(bike.fuelParams.etaEngine).toBeGreaterThan(0.1);
  });

  it('two full intervals over 300 km calibrate the bike, and the odometer follows', async () => {
    ok(await put({ odometerKm: 1000, at: day(1) }));
    // recorded all the way: the model said 10 L, the pump said 12
    ok(await put({ odometerKm: 1200, at: day(3), liters: 12, recordedKm: 200, recordedL: 10 }));
    const { bike, logs } = ok(
      await put({ odometerKm: 1400, at: day(5), liters: 12, recordedKm: 200, recordedL: 10 }),
    );
    expect(bike.calibration.factor).toBeCloseTo(1.1); // (1.2 + 1.2 + 2) / 4
    expect(bike.calibration).toMatchObject({ n: 2, km: 400, calibrated: true });
    expect(bike.odometerKm).toBe(1400);
    expect(logs.map((l) => l.odometerKm)).toEqual([1400, 1200, 1000]);
  });

  it('without recordings the interval is compared with mixed riding', async () => {
    ok(await put({ odometerKm: 1000, at: day(1) }));
    const { logs } = ok(await put({ odometerKm: 1200, at: day(3), liters: 11 }));
    expect(logs[0]!.rejected).toBeNull();
    const row = await h.deps.prisma.fuelLog.findUniqueOrThrow({ where: { id: logs[0]!.id } });
    expect(row.predictedLiters).toBeGreaterThan(5);
    expect(row.predictedLiters).toBeLessThan(16);
  });

  it('typing mistakes are kept, marked and left out', async () => {
    ok(await put({ odometerKm: 1000, at: day(1) }));
    ok(await put({ odometerKm: 1200, at: day(2), liters: 55, recordedKm: 200, recordedL: 10 }));
    const { bike, logs } = ok(await put({ odometerKm: 1100, at: day(3) }));
    expect(logs.map((l) => l.rejected)).toEqual(['odometer', 'implausible', null]);
    expect(bike.calibration).toMatchObject({ factor: 1, n: 0 });
  });

  it('sending the same fill-up twice changes nothing; correcting and deleting recalculate', async () => {
    ok(await put({ odometerKm: 1000, at: day(1) }));
    const id = randomUUID();
    const body = { odometerKm: 1200, at: day(3), liters: 12, recordedKm: 200, recordedL: 10 };
    const once = ok(await put(body, id));
    expect(ok(await put(body, id))).toEqual(once);
    expect(ok(await put({ ...body, liters: 10 }, id)).bike.calibration.factor).toBeCloseTo(1);
    const del = await h.app.inject({ method: 'DELETE', url: url(id), headers: rider });
    expect(ok(del).logs).toHaveLength(1);
    expect((await list()).bike.calibration.n).toBe(0);
    // gone already is fine: the phone repeats what it isn't sure about
    expect(
      (await h.app.inject({ method: 'DELETE', url: url(id), headers: rider })).statusCode,
    ).toBe(200);
  });

  it("nobody else's bike or fill-up", async () => {
    const id = randomUUID();
    ok(await put({}, id));
    expect((await put({}, randomUUID(), stranger)).statusCode).toBe(404);
    const model = await h.deps.prisma.motorcycleModel.findFirstOrThrow({
      where: { source: 'seed' },
    });
    const other = await h.app.inject({
      method: 'POST',
      url: '/me/motorcycles',
      headers: stranger,
      payload: { modelId: model.id },
    });
    const stolen = await h.app.inject({
      method: 'PUT',
      url: `/me/motorcycles/${other.json().id}/fuel-logs/${id}`,
      headers: stranger,
      payload: { liters: 1, odometerKm: 1, fullTank: true, at: day(1) },
    });
    expect(stolen.statusCode).toBe(409);
    expect((await list()).logs[0]!.liters).toBe(8);
  });

  it.each([
    ['no litres', { liters: 0 }],
    ['a date from the future', { at: new Date(Date.now() + 3 * 86_400_000).toISOString() }],
  ])('refuses %s', async (_, body) => {
    expect((await put(body)).statusCode).toBeGreaterThanOrEqual(400);
  });

  it('a calibrated bike plans with its own factor', async () => {
    const plan = async () =>
      (
        await h.app.inject({
          method: 'POST',
          url: '/trips/plan',
          headers: rider,
          payload: {
            bikeId,
            waypoints: [
              { lat: 36.655, lon: 51.4204 },
              { lat: 36.9031, lon: 50.6583 },
            ],
          },
        })
      ).json().fuel;
    const before = await plan();
    expect(before.calibrated).toBe(false);
    ok(await put({ odometerKm: 1000, at: day(1) }));
    ok(await put({ odometerKm: 1200, at: day(3), liters: 14, recordedKm: 200, recordedL: 10 }));
    ok(await put({ odometerKm: 1400, at: day(5), liters: 14, recordedKm: 200, recordedL: 10 }));
    const after = await plan();
    expect(after.calibrated).toBe(true);
    expect(after.medianL / before.medianL).toBeGreaterThan(1.12);
  });
});
