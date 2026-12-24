import { randomUUID } from 'node:crypto';
import {
  formatDecimalFa,
  reroutedSchema,
  tripPlanSchema,
  type PlanTripBody,
  type TripPlan,
} from '@ride/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ElevationProvider } from './providers/elevation';
import { PostgisOsmRoadAttributesProvider } from './providers/roadAttributes';
import type { RouteResult, RoutingProvider } from './providers/routing';
import type { WeatherProvider } from './providers/weather';
import { harness } from './test/harness';

const TEHRAN = { lat: 35.6892, lon: 51.389 };
const CHALUS = { lat: 36.655, lon: 51.4204 };
const RAMSAR = { lat: 36.9031, lon: 50.6583 };
// empty desert east of Tabas: our own little road network, away from any seed or fixture data
const W = { lat: 33.5, lon: 58.0 };
const E = { lat: 33.5, lon: 58.5 };
const REGION = 'itest-roads';
const WAYS = [990000001n, 990000002n, 990000003n, 990000004n, 990000005n];

type H = Awaited<ReturnType<typeof harness>>;
let h: H;
let rider: { authorization: string };
let bikeId: string;
const placeIds: string[] = [];

const plan = (body: Partial<PlanTripBody>, headers = rider) =>
  h.app.inject({
    method: 'POST',
    url: '/trips/plan',
    headers,
    payload: { waypoints: [TEHRAN, CHALUS, RAMSAR], ...body },
  });
const planOk = async (body: Partial<PlanTripBody>): Promise<TripPlan> => {
  const r = await plan(body);
  expect(r.statusCode, r.body.slice(0, 300)).toBe(200);
  return tripPlanSchema.parse(r.json());
};

async function addRoad(id: bigint, highway: string, surface: string, wkt: string, banned = false) {
  await h.deps.prisma.$executeRaw`
    INSERT INTO "RoadSegment" ("osmWayId", highway, surface, "motorcycleBanned", geom, "importedAt")
    VALUES (${id}, ${highway}, ${surface}, ${banned}, ST_GeomFromText(${wkt}, 4326), now())`;
}
async function addFuel(lon: number, lat = 33.5, fuelTypes: ('regular' | 'cng')[] = []) {
  const p = await h.deps.prisma.place.create({
    data: {
      name: `پمپ ${lon}`,
      source: 'admin',
      category: { connect: { key: 'fuel' } },
      fuelStation: { create: { fuelTypes } },
    },
  });
  await h.deps.prisma
    .$executeRaw`UPDATE "Place" SET point = ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326) WHERE id = ${p.id}::uuid`;
  placeIds.push(p.id);
  return p.id;
}

/** replace one provider for one test */
async function using<T>(over: Partial<H['deps']['providers']>, run: () => Promise<T>): Promise<T> {
  const before = { ...h.deps.providers };
  Object.assign(h.deps.providers, over);
  try {
    return await run();
  } finally {
    Object.assign(h.deps.providers, before);
  }
}
const cleanUp = async () => {
  await h.deps.prisma.roadSegment.deleteMany({ where: { osmWayId: { in: WAYS } } });
  await h.deps.prisma.province.deleteMany({ where: { key: REGION } });
};

beforeAll(async () => {
  h = await harness({ ROAD_ATTRIBUTES_PROVIDER: 'postgis-osm' });
  await cleanUp();
  rider = await h.as('rider');
  const model = await h.deps.prisma.motorcycleModel.findFirstOrThrow({
    where: { make: 'BMW', model: 'R 1250 GS' },
  });
  const r = await h.app.inject({
    method: 'POST',
    url: '/me/motorcycles',
    headers: rider,
    payload: { modelId: model.id },
  });
  bikeId = r.json().id;
  await h.deps.prisma.$executeRaw`
    INSERT INTO "Province" (key, "nameFa", bbox, geom, "importedAt", "roadsImportedAt")
    VALUES (${REGION}, 'کویر آزمون', ARRAY[57.9, 33.4, 58.6, 33.6]::float8[],
            ST_Multi(ST_MakeEnvelope(57.9, 33.4, 58.6, 33.6, 4326)), now(), now())`;
  await addRoad(WAYS[0]!, 'secondary', 'paved', 'LINESTRING(58.0 33.5, 58.25 33.5)');
  await addRoad(WAYS[1]!, 'track', 'unpaved', 'LINESTRING(58.25 33.5, 58.5 33.5)');
});
afterAll(async () => {
  await h.deps.prisma.place.deleteMany({ where: { id: { in: placeIds } } });
  await cleanUp();
  await h.close();
});

describe('POST /trips/plan', () => {
  it('Tehran → Chalus → Ramsar on mocks: route, elevation, difficulty, fuel, weather', async () => {
    const p = await planOk({ bikeId });
    expect(p.distanceM).toBeGreaterThan(150_000);
    expect(p.providers).toEqual({
      routing: 'mock',
      elevation: 'mock',
      weather: 'mock',
      roadAttributes: 'postgis-osm',
    });
    // every mock part is labelled
    expect(p.warnings).toEqual(
      expect.arrayContaining(['mock_geometry', 'mock_elevation', 'mock_weather']),
    );
    expect(p.elevation!.gainM).toBeGreaterThan(0);
    expect(p.difficulty.score).toBeGreaterThanOrEqual(1);
    expect(p.difficulty.breakdown).toHaveLength(8);
    expect(p.fuel!.lowL).toBeLessThan(p.fuel!.highL);
    expect(p.fuel!.calibrated).toBe(false);
    expect(p.fuel!.paramSource).toBe('estimate');
    expect(p.weather!.points.length).toBeGreaterThan(10);
    expect(p.weather!.score!.score).toBeGreaterThan(50);
    // chart arrays line up, start at 0 and end at the destination
    const n = p.profile.distM.length;
    expect([p.profile.etaS.length, p.profile.elevationM!.length, p.fuel!.cumHighL.length]).toEqual([
      n,
      n,
      n,
    ]);
    expect(n).toBeLessThanOrEqual(400);
    expect(p.profile.distM[0]).toBe(0);
    expect(p.profile.distM.at(-1)).toBeCloseTo(p.distanceM, 0);
    expect(p.fuel!.cumHighL.at(-1)).toBeCloseTo(p.fuel!.highL, 2);
    expect(new Date(p.arriveAt).getTime() - new Date(p.departAt).getTime()).toBeCloseTo(
      p.durationS * 1000,
      -4,
    );
  });

  it('works without a bike: everything but fuel', async () => {
    const p = await planOk({});
    expect(p.fuel).toBeNull();
    expect(p.weather).not.toBeNull();
  });

  it('outside the imported regions: surface unknown, preference honestly not applied', async () => {
    const p = await planOk({ options: { unpaved: 'avoid' } });
    expect(p.preference).toBe('no_road_data');
    expect(p.roads).toMatchObject({ knownShare: 0, unpavedShare: null });
    expect(p.roads.regions).toContainEqual({ key: REGION, nameFa: 'کویر آزمون' });
    expect(p.warnings).toContain('surface_unknown');
    expect(p.difficulty.unknown).toContain('unpaved');
    expect(p.difficulty.unknown).toContain('remoteness');
  });

  it('inside them: surface from the road table', async () => {
    const p = await planOk({ waypoints: [W, E], options: { unpaved: 'prefer' } });
    expect(p.preference).toBe('yes');
    expect(p.roads.knownShare).toBeGreaterThan(0.95);
    expect(p.roads.unpavedShare).toBeCloseTo(0.5, 1);
    expect(p.difficulty.unknown).not.toContain('unpaved');
    // the track half is slower than the asphalt half
    const mid = p.profile.distM.findIndex((d) => d >= p.distanceM / 2);
    expect(p.profile.etaS[mid]!).toBeLessThan(p.durationS * 0.4);
  });

  it('a route that needs آزادراه is refused, not silently planned', async () => {
    await addRoad(WAYS[2]!, 'motorway', 'paved', 'LINESTRING(58.0 33.45, 58.5 33.45)', true);
    const r = await plan({
      waypoints: [
        { lat: 33.45, lon: 58 },
        { lat: 33.45, lon: 58.5 },
      ],
    });
    expect(r.statusCode).toBe(422);
    expect(r.json().error).toBe('only_motorway_routes');
  });

  it('ranks alternatives, drops motorways, and plans the picked one', async () => {
    const mock = h.deps.providers.routing;
    const viaMotorway = { lat: 33.45, lon: 58.25 };
    const routing: RoutingProvider = {
      name: 'three',
      capabilities: () => mock.capabilities(),
      route: async (req) => {
        const one = async (waypoints: { lat: number; lon: number }[]): Promise<RouteResult> =>
          (await mock.route({ ...req, waypoints }))[0]!;
        const motorway = await one([
          { lat: 33.45, lon: 58 },
          viaMotorway,
          { lat: 33.45, lon: 58.5 },
        ]);
        const curvy = await one(
          Array.from({ length: 21 }, (_, i) => ({
            lat: 33.5 + (i % 2) * 0.004,
            lon: 58 + i * 0.025,
          })),
        );
        return [motorway, await one([W, E]), curvy];
      },
    };
    await using({ routing }, async () => {
      const straight = await planOk({ waypoints: [W, E] });
      expect(straight.droppedMotorway).toBe(1);
      expect(straight.alternatives).toHaveLength(2);
      expect(straight.distanceM).toBe(straight.alternatives[0]!.distanceM);
      const second = await planOk({ waypoints: [W, E], pick: 1 });
      expect(second.picked).toBe(1);
      expect(second.distanceM).toBe(second.alternatives[1]!.distanceM);
      expect(second.distanceM).not.toBe(straight.distanceM);
      expect((await plan({ waypoints: [W, E], pick: 2 })).statusCode).toBe(422);
    });
  });

  describe('fuel stops', () => {
    it('no known station and not enough fuel: says so, with the place where the reserve starts', async () => {
      const p = await planOk({ waypoints: [W, E], bikeId, startFuelL: 4 });
      expect(p.fuel!.stops).toMatchObject({
        feasible: false,
        problem: 'no_station_in_reach',
        stops: [],
      });
      expect(p.fuel!.stops.reserveAtM).toBeGreaterThan(0);
      expect(p.fuel!.stops.reserveAtM).toBeLessThan(p.distanceM);
    });
    it('plans a stop at a station in the corridor, with an estimated detour', async () => {
      const id = await addFuel(58.12, 33.51); // ~1.1 km off the road
      await addFuel(58.12, 33.58); // ~9 km off: outside the corridor
      await addFuel(58.1, 33.5, ['cng']); // sells no petrol
      const p = await planOk({ waypoints: [W, E], bikeId, startFuelL: 4 });
      expect(p.fuel!.stations.map((s) => s.id)).toEqual([id]);
      const [s] = p.fuel!.stations;
      expect(s!.atM).toBeCloseTo(0.24 * p.distanceM, -3);
      expect(s!.detourM).toBeGreaterThan(2 * 1100 * 1.35);
      expect(s!.detourM).toBeLessThan(2 * 1130 * 1.45);
      expect(p.fuel!.stops).toMatchObject({ feasible: true, stops: [{ id }] });
    });
    it('more fuel than the tank holds counts as full', async () => {
      const p = await planOk({ waypoints: [W, E], bikeId, startFuelL: 60 });
      expect(p.fuel!.startL).toBe(20);
    });
    it('someone else’s bike does not exist', async () => {
      const r = await plan({ bikeId }, await h.as('rider'));
      expect(r.json()).toEqual({ error: 'bike_not_found' });
    });
  });

  describe('when a service fails', () => {
    const boom = async () => {
      throw new Error('down');
    };
    it('elevation down: plan without it, no invented flat road', async () => {
      const elevation: ElevationProvider = { name: 'broken', elevations: boom };
      await using({ elevation }, async () => {
        const p = await planOk({ bikeId });
        expect(p.elevation).toBeNull();
        expect(p.profile.elevationM).toBeNull();
        expect(p.warnings).toContain('elevation_unavailable');
        expect(p.difficulty.unknown).toEqual(
          expect.arrayContaining(['elevation', 'grade', 'altitude']),
        );
        expect(p.fuel).not.toBeNull();
      });
    });
    it('weather down: plan without it', async () => {
      const weather: WeatherProvider = { name: 'broken', horizonHours: 72, hourly: boom };
      await using({ weather }, async () => {
        const p = await planOk({ bikeId });
        expect(p.weather).toBeNull();
        expect(p.warnings).toContain('weather_unavailable');
        expect(p.fuel!.highL).toBeGreaterThan(0);
      });
    });
    it('routing down: a clear error', async () => {
      const routing = {
        ...h.deps.providers.routing,
        name: 'broken',
        route: boom,
        capabilities: () => h.deps.providers.routing.capabilities(),
      };
      await using({ routing }, async () => {
        const r = await plan({});
        expect([r.statusCode, r.json().error]).toEqual([502, 'routing_unavailable']);
      });
    });
  });

  it('beyond the forecast: no weather score instead of a guess', async () => {
    const p = await planOk({ departAt: new Date(Date.now() + 30 * 86_400_000).toISOString() });
    expect(p.weather!.score).toBeNull();
    expect(p.weather!.alerts).toEqual([]);
    expect(p.warnings).toContain('weather_beyond_forecast');
  });

  it('rejects bad input', async () => {
    expect((await plan({ waypoints: [TEHRAN] })).statusCode).toBe(400);
    expect((await plan({ waypoints: [TEHRAN, { lat: 48.85, lon: 2.35 }] })).json().error).toBe(
      'outside_iran',
    );
    expect((await plan({ waypoints: [TEHRAN, TEHRAN] })).json().error).toBe('route_too_short');
    expect(
      (await plan({ departAt: new Date(Date.now() - 86_400_000).toISOString() })).json().error,
    ).toBe('depart_in_past');
    expect((await plan({}, {} as typeof rider)).statusCode).toBe(401);
  });
});

describe('POST /trips/reroute', () => {
  const reroute = (body: object, headers: Record<string, string> = rider) =>
    h.app.inject({ method: 'POST', url: '/trips/reroute', headers, payload: body });

  it('gives a new route from here through the stops ahead, without asking other services', async () => {
    const broken = {
      name: 'broken',
      elevations: () => Promise.reject(new Error('must not be asked')),
      hourly: () => Promise.reject(new Error('must not be asked')),
    };
    const elevations = vi.spyOn(broken, 'elevations');
    const hourly = vi.spyOn(broken, 'hourly');
    await using(
      {
        elevation: broken as unknown as ElevationProvider,
        weather: broken as unknown as WeatherProvider,
      },
      async () => {
        const r = await reroute({ waypoints: [TEHRAN, CHALUS, RAMSAR] });
        expect(r.statusCode, r.body.slice(0, 300)).toBe(200);
        const p = reroutedSchema.parse(r.json());
        expect(p.provider).toBe('mock');
        expect(p.warnings).toContain('mock_geometry');
        expect(p.waypoints).toEqual([TEHRAN, CHALUS, RAMSAR]);
        expect(p.maneuvers.map((m) => m.type)).toEqual(['depart', 'turn', 'arrive']);
        expect(p.profile.distM[0]).toBe(0);
        expect(p.profile.distM.at(-1)).toBe(p.distanceM);
        expect(p.profile.etaS.at(-1)).toBe(p.durationS);
      },
    );
    expect(elevations).not.toHaveBeenCalled();
    expect(hourly).not.toHaveBeenCalled();
  });

  it('is the same way the planner would choose, options included', async () => {
    const options = { cruiseKph: 60, unpaved: 'avoid' as const };
    const planned = await planOk({ options });
    const r = await reroute({ waypoints: [TEHRAN, CHALUS, RAMSAR], options });
    const p = reroutedSchema.parse(r.json());
    expect(p.geometry).toEqual(planned.geometry);
    expect(p.durationS).toBe(planned.durationS);
    expect(p.profile).toEqual({ distM: planned.profile.distM, etaS: planned.profile.etaS });
  });

  it('never leads onto آزادراه', async () => {
    await addRoad(WAYS[4]!, 'motorway', 'paved', 'LINESTRING(58.0 33.55, 58.5 33.55)', true);
    const r = await reroute({
      waypoints: [
        { lat: 33.55, lon: 58.0 },
        { lat: 33.55, lon: 58.5 },
      ],
    });
    expect(r.statusCode).toBe(422);
    expect(r.json().error).toBe('only_motorway_routes');
  });

  it('needs a signed-in rider and a real way', async () => {
    expect((await reroute({ waypoints: [TEHRAN, CHALUS] }, {})).statusCode).toBe(401);
    expect((await reroute({ waypoints: [TEHRAN] })).statusCode).toBe(400);
    expect((await reroute({ waypoints: [TEHRAN, { lat: 41.0, lon: 29.0 }] })).statusCode).toBe(422);
  });
});

describe('saved trips and sharing', () => {
  const save = (id: string, planId: string, title = 'جاده چالوس', headers = rider) =>
    h.app.inject({ method: 'PUT', url: `/trips/${id}`, headers, payload: { planId, title } });
  const call = (
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    headers: Partial<typeof rider> = rider,
  ) => h.app.inject({ method, url, headers });

  it('saves the plan as it was shown, lists it, and gives it back whole', async () => {
    const p = await planOk({ bikeId });
    const id = randomUUID();
    const r = await save(id, p.planId);
    expect(r.statusCode).toBe(200);
    expect(r.json().plan).toEqual(p);
    expect((await call('GET', `/trips/${id}`)).json().plan).toEqual(p);
    const list = (await call('GET', '/trips')).json();
    expect(list.find((t: { id: string }) => t.id === id)).toEqual({
      id,
      title: 'جاده چالوس',
      createdAt: expect.any(String),
      distanceM: p.distanceM,
      durationS: p.durationS,
      difficulty: p.difficulty.score,
      shareSlug: null,
    });
    // a retry after a lost answer changes nothing; a new title is a rename
    expect((await save(id, p.planId, 'شمال')).json().title).toBe('شمال');
    const again = (await call('GET', '/trips')).json().filter((t: { id: string }) => t.id === id);
    expect(again).toHaveLength(1);
  });

  it('an unknown or someone else’s plan cannot be saved', async () => {
    expect((await save(randomUUID(), randomUUID())).json()).toEqual({ error: 'plan_expired' });
    const p = await planOk({});
    const other = await h.as('rider');
    expect((await save(randomUUID(), p.planId, 'x', other)).json()).toEqual({
      error: 'plan_expired',
    });
  });

  it('trips are private: another rider can neither read, overwrite nor delete', async () => {
    const p = await planOk({});
    const id = randomUUID();
    await save(id, p.planId);
    const other = await h.as('rider');
    expect((await call('GET', `/trips/${id}`, other)).statusCode).toBe(404);
    expect((await call('DELETE', `/trips/${id}`, other)).statusCode).toBe(404);
    expect((await call('POST', `/trips/${id}/share`, other)).statusCode).toBe(404);
    const theirs = (
      await h.app.inject({
        method: 'POST',
        url: '/trips/plan',
        headers: other,
        payload: { waypoints: [TEHRAN, CHALUS] },
      })
    ).json();
    expect((await save(id, theirs.planId, 'x', other)).statusCode).toBe(404);
    expect((await call('GET', `/trips/${id}`)).json().title).toBe('جاده چالوس');
  });

  it('a share link shows the route but not the rider, bike, fuel or departure', async () => {
    const p = await planOk({ bikeId });
    const id = randomUUID();
    await save(id, p.planId, '<b>شمال</b>');
    const { slug } = (await call('POST', `/trips/${id}/share`)).json();
    expect(slug).toMatch(/^[\w-]{12,}$/);
    expect((await call('POST', `/trips/${id}/share`)).json().slug).toBe(slug); // stable

    const shared = await call('GET', `/shared/trips/${slug}`, {});
    expect(shared.statusCode).toBe(200);
    expect(shared.json()).toMatchObject({
      title: '<b>شمال</b>',
      distanceM: p.distanceM,
      geometry: p.geometry,
    });
    for (const key of ['fuel', 'departAt', 'arriveAt', 'planId', 'weather', 'userId', 'bikeId'])
      expect(shared.json()).not.toHaveProperty(key);

    const page = await call('GET', `/t/${slug}`, {});
    expect(page.headers['content-type']).toMatch(/text\/html/);
    expect(page.headers['content-security-policy']).toContain("default-src 'none'");
    expect(page.headers['x-robots-tag']).toBe('noindex');
    expect(page.body).toContain('dir="rtl"');
    expect(page.body).toContain('&lt;b&gt;شمال&lt;/b&gt;');
    expect(page.body).not.toContain('<b>شمال');
    expect(page.body).toContain(`${formatDecimalFa(p.difficulty.score)} از ۱۰`);
    expect(page.body).toContain('مسیر نمایشی'); // the mock route says it isn't real
    expect(page.body).toContain('ارتفاع‌ها نمایشی');
    expect(page.body).not.toContain('openstreetmap.org'); // none of its data was used here
    expect(page.body).not.toMatch(/https?:\/\/(?!www\.w3\.org|www\.openstreetmap\.org)/); // no foreign assets

    expect((await call('DELETE', `/trips/${id}/share`)).statusCode).toBe(204);
    expect((await call('GET', `/shared/trips/${slug}`, {})).statusCode).toBe(404);
    expect((await call('GET', `/t/${slug}`, {})).statusCode).toBe(404);
  });

  it('delete removes the trip and its link', async () => {
    const p = await planOk({});
    const id = randomUUID();
    await save(id, p.planId);
    const { slug } = (await call('POST', `/trips/${id}/share`)).json();
    expect((await call('DELETE', `/trips/${id}`)).statusCode).toBe(204);
    expect((await call('GET', `/trips/${id}`)).statusCode).toBe(404);
    expect((await call('GET', `/shared/trips/${slug}`, {})).statusCode).toBe(404);
  });
});

describe('road attributes from PostGIS', () => {
  const provider = () => new PostgisOsmRoadAttributesProvider(h.deps.prisma);
  const line = (n: number, lat: number, from = 58, to = 58.5) =>
    Array.from({ length: n + 1 }, (_, i) => ({ lat, lon: from + ((to - from) * i) / n }));

  it('follows the roads and covers the whole line', async () => {
    const segs = await provider().attributesAlong(line(100, 33.5));
    expect(segs.map((s) => [s.highway, s.surface])).toEqual([
      ['secondary', 'paved'],
      ['track', 'unpaved'],
    ]);
    expect(segs[0]!.fromIndex).toBe(0);
    expect(segs[1]!.fromIndex).toBe(segs[0]!.toIndex);
    expect(segs[1]!.toIndex).toBe(100);
    expect(segs[0]!.source).toBe('osm');
  });
  it('100 m away is another road, not this one', async () => {
    expect((await provider().attributesAlong(line(50, 33.501))).map((s) => s.highway)).toEqual([
      'unknown',
    ]);
  });
  it('a road that only crosses the route is not followed', async () => {
    await addRoad(WAYS[3]!, 'motorway', 'paved', 'LINESTRING(58.1 33.49, 58.1 33.51)', true);
    const segs = await provider().attributesAlong(line(1000, 33.5));
    expect(segs.some((s) => s.highway === 'motorway')).toBe(false);
  });
  it('lists only regions whose roads were imported', async () => {
    const key = 'itest-area';
    await h.deps.prisma.province.deleteMany({ where: { key } });
    await h.deps.prisma.province.create({
      data: { key, nameFa: 'مستطیل', bbox: [1, 1, 2, 2], importedAt: new Date() },
    });
    const regions = await provider().regions();
    await h.deps.prisma.province.deleteMany({ where: { key } });
    expect(regions).toContainEqual({ key: REGION, nameFa: 'کویر آزمون' });
    expect(regions.map((r) => r.key)).not.toContain(key);
  });
});

describe('آزادراه without road data', () => {
  // a real service names its roads; ours knows nothing about these
  const service = (names: string[][]): RoutingProvider => {
    const mock = h.deps.providers.routing;
    return {
      name: 'service',
      capabilities: () => mock.capabilities(),
      route: async (req) =>
        Promise.all(
          names.map(async (roads) => {
            const [r] = await mock.route({ ...req, waypoints: [TEHRAN, CHALUS] });
            const part = r!.distanceM / roads.length;
            const maneuvers = roads.map((roadName, i) => ({
              type: i ? ('continue' as const) : ('depart' as const),
              location: TEHRAN,
              distanceFromStartM: i * part,
              roadName,
            }));
            return { ...r!, warnings: [], maneuvers };
          }),
        ),
    };
  };

  it('a route whose road is called آزادراه is dropped', async () => {
    const routing = service([['خیابان', 'آزادراه تهران - شمال'], ['جاده چالوس']]);
    const p = await using({ routing }, () => planOk({}));
    expect(p.droppedMotorway).toBe(1);
    expect(p.maneuvers[0]!.roadName).toBe('جاده چالوس');
  });
  it('other spellings count too; when only such routes exist, there is no plan', async () => {
    const routing = service([['ازادراه تهران شمال'], ['آزاد راه کرج']]);
    await using({ routing }, async () => {
      const r = await plan({});
      expect([r.statusCode, r.json().error]).toEqual([422, 'only_motorway_routes']);
    });
  });
  it('otherwise says that nobody checked it', async () => {
    const p = await using({ routing: service([['جاده چالوس']]) }, () => planOk({}));
    expect(p.warnings).toContain('motorway_unchecked');
    expect((await planOk({})).warnings).not.toContain('motorway_unchecked'); // the mock has no roads
  });
});

describe('online place search', () => {
  it('needs a session and answers with the provider name', async () => {
    const url = `/geocode?q=${encodeURIComponent('رامسر')}`;
    expect((await h.app.inject({ url })).statusCode).toBe(401);
    const r = await h.app.inject({ url, headers: rider });
    expect(r.json()).toEqual({
      provider: 'mock',
      hits: [{ name: 'رامسر', region: 'مازندران', lat: 36.9031, lon: 50.6583 }],
    });
  });
  it('service down: 502, not an empty list', async () => {
    const geocoding = {
      name: 'broken',
      search: () => Promise.reject(new Error('down')),
      reverse: () => Promise.reject(new Error('down')),
    };
    const r = await using({ geocoding }, () =>
      h.app.inject({ url: '/geocode?q=abc', headers: rider }),
    );
    expect([r.statusCode, r.json().error]).toEqual([502, 'search_unavailable']);
  });
});
