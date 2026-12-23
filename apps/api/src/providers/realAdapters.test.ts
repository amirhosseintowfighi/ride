/** The real adapters against stand-ins for their services. Live runs: realAdapters.live.ts */
import { haversineM } from '@ride/geo';
import { describe, expect, it } from 'vitest';
import {
  elevationContract,
  geocodingContract,
  routingContract,
  weatherContract,
} from './contracts';
import {
  encodePolyline,
  fakeFetch,
  neshanRoute,
  neshanStandIn,
  openMeteoStandIn,
} from './contracts/standins';
import { OpenMeteoElevationProvider } from './elevation';
import { ProviderError } from './errors';
import { NeshanGeocodingProvider } from './geocoding';
import { NeshanRoutingProvider, type RouteRequest } from './routing';
import { OpenMeteoWeatherProvider } from './weather';

const OM = 'https://api.open-meteo.com';
routingContract(() => new NeshanRoutingProvider('key', neshanStandIn()));
geocodingContract(() => new NeshanGeocodingProvider('key', neshanStandIn()), 'ماسوله');
elevationContract(() => new OpenMeteoElevationProvider(OM, openMeteoStandIn()));
weatherContract(() => new OpenMeteoWeatherProvider(OM, openMeteoStandIn()));

const A = { lat: 35.7, lon: 51.4 };
const B = { lat: 35.8, lon: 51.4 };
const C = { lat: 35.8, lon: 51.5 };
const D = { lat: 35.9, lon: 51.5 };
const req = (over: Partial<RouteRequest> = {}): RouteRequest => ({
  waypoints: [A, D],
  avoidMotorway: true,
  avoidTrunk: false,
  avoidUnpaved: false,
  avoidFerries: true,
  alternatives: 0,
  ...over,
});
const errorOf = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('should have failed');
    },
    (e: ProviderError) => e,
  );

describe('Neshan routing', () => {
  it('asks for the motorcycle profile, with the key in the header only', async () => {
    const f = neshanStandIn();
    await new NeshanRoutingProvider('s3cret', f).route(
      req({ waypoints: [A, B, C, D], alternatives: 2 }),
    );
    const { url, headers } = f.calls[0]!;
    expect(url.origin + url.pathname).toBe('https://api.neshan.org/v4/direction');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      type: 'motorcycle',
      origin: '35.7,51.4',
      waypoints: '35.8,51.4|35.8,51.5',
      destination: '35.9,51.5',
      alternative: 'true',
    });
    expect(headers.get('api-key')).toBe('s3cret');
    expect(url.href).not.toContain('s3cret');
  });

  it('uses the detailed step lines, and turns measured from them', async () => {
    const f = fakeFetch(() => ({
      routes: [
        neshanRoute([
          [
            { name: 'الف', type: 'depart', points: [A, B] },
            { name: 'ب', type: 'turn', modifier: 'right', points: [B, C] },
            { name: 'پ', type: 'turn', modifier: 'left', points: [C, D] },
          ],
        ]),
      ],
    }));
    const [r] = await new NeshanRoutingProvider('k', f).route(req());
    expect(r!.geometry).toEqual([A, B, C, D]); // no doubled joints
    expect(r!.maneuvers.map((m) => [m.type, m.roadName])).toEqual([
      ['depart', 'الف'],
      ['turn', 'ب'],
      ['turn', 'پ'],
      ['arrive', undefined],
    ]);
    expect(r!.maneuvers[1]!.turnDeg).toBeCloseTo(90, -1);
    expect(r!.maneuvers[2]!.turnDeg).toBeCloseTo(-90, -1);
    expect(r!.maneuvers[1]!.location).toEqual(B);
    expect(r!.maneuvers[1]!.distanceFromStartM).toBeCloseTo(haversineM(A, B), -1);
    expect(r!.maneuvers.at(-1)!.distanceFromStartM).toBeCloseTo(r!.distanceM, -1);
  });

  it('a via point is one waypoint, not an arrival and a new departure', async () => {
    const [r] = await new NeshanRoutingProvider('k', neshanStandIn()).route(
      req({ waypoints: [A, C, D] }),
    );
    const types = r!.maneuvers.map((m) => m.type);
    expect(types.filter((t) => t === 'depart' || t === 'arrive')).toEqual(['depart', 'arrive']);
    expect(types.filter((t) => t === 'waypoint')).toHaveLength(1);
  });

  it.each([
    ['rotary', 'roundabout'],
    ['roundabout', 'roundabout'],
    ['exit rotary', 'continue'],
    ['fork', 'fork'],
    ['off ramp', 'fork'],
    ['merge', 'merge'],
    ['new name', 'continue'],
    ['end of road', 'turn'],
    ['something new', 'continue'],
  ])('%s → %s', async (type, expected) => {
    const f = fakeFetch(() => ({
      routes: [
        neshanRoute([
          [
            { name: '', type: 'depart', points: [A, B] },
            { name: '', type, points: [B, C] },
          ],
        ]),
      ],
    }));
    const [r] = await new NeshanRoutingProvider('k', f).route(req());
    expect(r!.maneuvers[1]!.type).toBe(expected);
  });
  it('a uturn is known by its modifier', async () => {
    const f = fakeFetch(() => ({
      routes: [
        neshanRoute([
          [
            { name: '', type: 'depart', points: [A, B] },
            { name: '', type: 'turn', modifier: 'uturn', points: [B, A] },
          ],
        ]),
      ],
    }));
    const [r] = await new NeshanRoutingProvider('k', f).route(req());
    expect(r!.maneuvers[1]!.type).toBe('uturn');
  });

  it('alternatives come from the service; a single one is said', async () => {
    const p = new NeshanRoutingProvider('k', neshanStandIn());
    const two = await p.route(req({ alternatives: 2 }));
    expect(two).toHaveLength(2);
    expect(two[0]!.warnings).not.toContain('alternatives_not_supported');
    const one = await new NeshanRoutingProvider(
      'k',
      fakeFetch(() => ({
        routes: [neshanRoute([[{ name: '', type: 'depart', points: [A, D] }]])],
      })),
    ).route(req({ alternatives: 2 }));
    expect(one[0]!.warnings).toContain('alternatives_not_supported');
  });

  it('motorcycle refused: falls back to car and says so', async () => {
    const real = neshanStandIn();
    const f = fakeFetch((url) =>
      url.searchParams.get('type') === 'motorcycle'
        ? Response.json({ status: 'INVALID_ARGUMENT' }, { status: 400 })
        : real(url),
    );
    const [r] = await new NeshanRoutingProvider('k', f).route(req());
    expect(f.calls.map((c) => c.url.searchParams.get('type'))).toEqual(['motorcycle', 'car']);
    expect(r!.warnings).toContain('motorcycle_profile_not_supported');
  });

  it('no routes is an empty list, not an error', async () => {
    const p = new NeshanRoutingProvider(
      'k',
      fakeFetch(() => ({ routes: [] })),
    );
    expect(await p.route(req())).toEqual([]);
  });

  it.each([
    [480, false],
    [481, true],
    [482, true],
    [483, false],
    [485, false],
    [500, true],
  ])('error %i: retryable %s, no fallback, and never shows the key', async (status, retryable) => {
    const f = fakeFetch(() => Response.json({ message: 'x' }, { status }));
    const e = await errorOf(new NeshanRoutingProvider('s3cret', f).route(req()));
    expect(e).toBeInstanceOf(ProviderError);
    expect(e.retryable).toBe(retryable);
    expect(e.message).toContain(String(status));
    expect(e.message).not.toContain('s3cret');
    expect(f.calls).toHaveLength(1);
  });

  it('an answer in another shape is an error, not a crash or a guess', async () => {
    const f = fakeFetch(() => ({ routes: [{ legs: 'x' }] }));
    expect(await errorOf(new NeshanRoutingProvider('k', f).route(req()))).toBeInstanceOf(
      ProviderError,
    );
  });
  it('a dead network is a retryable error', async () => {
    const f = (async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    expect((await errorOf(new NeshanRoutingProvider('k', f).route(req()))).retryable).toBe(true);
  });
  it('steps without lines fall back to the overview line', async () => {
    const route = neshanRoute([[{ name: '', type: 'depart', points: [A, B, D] }]]);
    route.overview_polyline.points = encodePolyline([A, B, D]);
    for (const l of route.legs) for (const s of l.steps) s.polyline = '';
    const [r] = await new NeshanRoutingProvider(
      'k',
      fakeFetch(() => ({ routes: [route] })),
    ).route(req());
    expect(r!.geometry).toEqual([A, B, D]);
  });
});

describe('Neshan geocoding', () => {
  it('searches near the rider and reads x as longitude', async () => {
    const f = neshanStandIn();
    const [hit] = await new NeshanGeocodingProvider('k', f).search({ text: 'ماسوله', near: A });
    expect(Object.fromEntries(f.calls[0]!.url.searchParams)).toEqual({
      term: 'ماسوله',
      lat: '35.7',
      lng: '51.4',
    });
    expect(hit).toEqual({
      name: 'ماسوله',
      location: { lat: 37.1547, lon: 48.9896 },
      kind: 'village',
      region: 'فومن، گیلان',
      source: 'provider',
    });
  });
  it('reverse gives the address at the asked point', async () => {
    const p = { lat: 37.1547, lon: 48.9896 };
    expect(await new NeshanGeocodingProvider('k', neshanStandIn()).reverse(p)).toEqual({
      name: 'ماسوله، گیلان',
      location: p,
      kind: 'address',
      region: 'گیلان',
      source: 'provider',
    });
  });
  it('a bad key is an error, not «nothing found»', async () => {
    const f = fakeFetch(() => Response.json({}, { status: 480 }));
    const p = new NeshanGeocodingProvider('k', f);
    expect(await errorOf(p.search({ text: 'x' }))).toBeInstanceOf(ProviderError);
    expect(await errorOf(p.reverse(A))).toBeInstanceOf(ProviderError);
  });
});

describe('Open-Meteo elevation', () => {
  it('sends 100 points a call and keeps the order', async () => {
    const f = openMeteoStandIn();
    const pts = Array.from({ length: 250 }, (_, i) => ({ lat: 30 + i / 100, lon: 51 }));
    const e = await new OpenMeteoElevationProvider(OM, f).elevations(pts);
    expect(f.calls).toHaveLength(3);
    expect(e).toHaveLength(250);
    e.forEach((v, i) => expect(v).toBeCloseTo((30 + i / 100) * 10, 6));
  });
  it('missing cells are null', async () => {
    const f = fakeFetch(() => ({ elevation: [12, null] }));
    expect(await new OpenMeteoElevationProvider(OM, f).elevations([A, B])).toEqual([12, null]);
  });
  it('a short answer is an error: values would land on the wrong points', async () => {
    const f = fakeFetch(() => ({ elevation: [12] }));
    expect(await errorOf(new OpenMeteoElevationProvider(OM, f).elevations([A, B]))).toBeInstanceOf(
      ProviderError,
    );
  });
  it('the daily limit is a retryable error with the reason', async () => {
    const reason = 'Daily API request limit exceeded. Please try again tomorrow.';
    const f = fakeFetch(() => Response.json({ error: true, reason }, { status: 429 }));
    const e = await errorOf(new OpenMeteoElevationProvider(OM, f).elevations([A]));
    expect(e.retryable).toBe(true);
    expect(e.message).toContain('Daily API request limit');
  });
});

describe('Open-Meteo weather', () => {
  const now = new Date('2026-12-23T06:20:00Z');
  const at = (h: number) => new Date(now.getTime() + h * 3_600_000);
  const make = (f = openMeteoStandIn()) => new OpenMeteoWeatherProvider(OM, f, () => now);

  it('one call for all points, each at its own hour', async () => {
    const f = openMeteoStandIn();
    const s = await make(f).hourly([
      { location: A, at: at(0) },
      { location: D, at: at(3) },
    ]);
    expect(f.calls).toHaveLength(1);
    const q = f.calls[0]!.url.searchParams;
    expect(q.get('latitude')).toBe('35.7,35.9');
    expect(q.get('start_hour')).toBe('2026-12-23T06:00');
    expect(q.get('timeformat')).toBe('unixtime');
    expect(q.get('wind_speed_unit')).toBe('kmh');
    expect(s[0]).toMatchObject({ slot: new Date('2026-12-23T06:00:00Z'), tempC: 0, windKph: 0 });
    expect(s[1]).toMatchObject({ slot: new Date('2026-12-23T09:00:00Z'), tempC: 103 });
  });
  it('rain and gusts are read from the next hour: they cover the hour before their time', async () => {
    const [s] = await make().hourly([{ location: A, at: at(2) }]);
    expect(s).toMatchObject({ tempC: 0, windKph: 0, windFromDeg: 0, visibilityM: 0 });
    expect(s).toMatchObject({ precipMm: 1, precipProbPct: 1, gustKph: 1 });
  });
  it('mixes known hours with hours beyond the forecast', async () => {
    const f = openMeteoStandIn();
    const p = make(f);
    const s = await p.hourly([
      { location: A, at: at(1) },
      { location: B, at: at(p.horizonHours + 5) },
    ]);
    expect(s[0]!.tempC).toBe(0);
    expect(s[1]!.tempC).toBeNull();
    expect(f.calls[0]!.url.searchParams.get('latitude')).toBe('35.7');
  });
  it('reads a real answer (recorded 2026-12-23: Masuleh and Chalus)', async () => {
    const units = { time: 'unixtime', temperature_2m: '°C', wind_speed_10m: 'km/h' };
    const time = [1798059600, 1798063200];
    const f = fakeFetch(() => [
      {
        latitude: 37.13167,
        longitude: 49.088,
        generationtime_ms: 0.29,
        utc_offset_seconds: 0,
        timezone: 'GMT',
        timezone_abbreviation: 'GMT',
        elevation: 981,
        hourly_units: units,
        hourly: {
          time,
          temperature_2m: [1.8, 1.8],
          precipitation: [0, 0],
          precipitation_probability: [0, 0],
          wind_speed_10m: [4.7, 4.5],
          wind_gusts_10m: [9.4, 9.7],
          wind_direction_10m: [247, 241],
          visibility: [140, 200],
        },
      },
      {
        latitude: 36.65673,
        longitude: 51.390556,
        elevation: 21,
        location_id: 1,
        hourly_units: units,
        hourly: {
          time,
          temperature_2m: [8.4, 8.3],
          precipitation: [0, 0],
          precipitation_probability: [48, 45],
          wind_speed_10m: [4.7, 5.4],
          wind_gusts_10m: [8.3, 9],
          wind_direction_10m: [261, 262],
          visibility: [1640, 2080],
        },
      },
    ]);
    const when = new Date(1798059600 * 1000 + 60_000);
    const s = await new OpenMeteoWeatherProvider(OM, f, () => when).hourly([
      { location: A, at: when },
      { location: B, at: when },
    ]);
    expect(s.map((x) => [x.tempC, x.windKph, x.gustKph, x.precipProbPct, x.visibilityM])).toEqual([
      [1.8, 4.7, 9.7, 0, 140],
      [8.4, 4.7, 9, 45, 1640],
    ]);
  });
  it('nothing to ask: no call', async () => {
    const f = openMeteoStandIn();
    expect(await make(f).hourly([])).toEqual([]);
    expect(f.calls).toHaveLength(0);
  });
  it('a value the model lacks stays null', async () => {
    const f = fakeFetch(() => ({
      hourly: {
        time: [
          Date.parse('2026-12-23T06:00:00Z') / 1000,
          Date.parse('2026-12-23T07:00:00Z') / 1000,
        ],
        temperature_2m: [4, 5],
        visibility: [null, null],
      },
    }));
    const [s] = await make(f).hourly([{ location: A, at: at(0) }]);
    expect(s).toMatchObject({ tempC: 4, visibilityM: null, gustKph: null });
  });
});
