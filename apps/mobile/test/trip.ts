import type { SavedTrip, TripPlan } from '@ride/shared';
import type { TripDisk } from '../src/trips/disk';

export const BIKE_ID = '00000000-0000-4000-8000-0000000000b1';
export const TRIP_ID = '00000000-0000-4000-8000-0000000000c1';

/** 100 km with round numbers: 5 L/100 km at the high estimate, one station halfway. */
export function fakePlan(over: Partial<TripPlan> = {}): TripPlan {
  const distM = Array.from({ length: 11 }, (_, i) => i * 10_000);
  const geometry = distM.map((_, i): [number, number] => [49 + i * 0.1, 37]);
  return {
    planId: '00000000-0000-4000-8000-0000000000d1',
    createdAt: '2026-12-23T06:00:00.000Z',
    waypoints: [
      { lat: 37, lon: 49 },
      { lat: 37, lon: 50 },
    ],
    options: { preferCurvy: false, unpaved: 'any', avoidHighways: false, cruiseKph: 100 },
    departAt: '2026-12-23T06:00:00.000Z',
    arriveAt: '2026-12-23T08:00:00.000Z',
    providers: {
      routing: 'mock',
      elevation: 'mock',
      weather: 'mock',
      roadAttributes: 'postgis-osm',
    },
    warnings: ['mock_geometry', 'mock_elevation', 'mock_weather'],
    preference: 'not_needed',
    droppedMotorway: 0,
    alternatives: [
      {
        distanceM: 100_000,
        durationS: 7200,
        curvatureDegPerKm: 50,
        unpavedShare: null,
        trunkShare: null,
        geometry,
      },
    ],
    picked: 0,
    distanceM: 100_000,
    durationS: 7200,
    geometry,
    maneuvers: [],
    profile: {
      distM,
      etaS: distM.map((d) => (d / 100_000) * 7200),
      elevationM: distM.map((_, i) => 100 + i * 100),
    },
    elevation: { gainM: 1000, minM: 100, maxM: 1100, maxGradePct: 4 },
    roads: {
      knownShare: 0,
      unpavedShare: null,
      trunkShare: null,
      regions: [{ key: 'ir-01', nameFa: 'گیلان' }],
    },
    difficulty: {
      score: 4.5,
      breakdown: [
        { key: 'distance', value: 100, sub: 0.15, weight: 0.12 },
        { key: 'curvature', value: 300, sub: 0.6, weight: 0.16 },
        { key: 'unpaved', value: null, sub: null, weight: 0.22 },
      ],
      unknown: ['unpaved'],
    },
    fuel: {
      bikeId: BIKE_ID,
      tankL: 8,
      reserveL: 1.2,
      startL: 8,
      calibrated: false,
      paramSource: 'estimate',
      lowL: 4,
      medianL: 4.5,
      highL: 5,
      per100: { low: 4, median: 4.5, high: 5 },
      cumHighL: distM.map((d) => (d / 100_000) * 5),
      stations: [
        {
          id: 's1',
          name: 'پمپ‌بنزین فومن',
          lat: 37,
          lon: 49.5,
          atM: 50_000,
          detourM: 2000,
          fuelTypes: [],
        },
      ],
      range: { endL: 3, reserveAtM: null, emptyAtM: null, kmAfterRoute: 36 },
      stops: {
        feasible: true,
        problem: null,
        stops: [],
        endL: 3,
        reserveAtM: null,
        emptyAtM: null,
      },
    },
    weather: {
      fetchedAt: '2026-12-23T06:00:00.000Z',
      points: [],
      alerts: [{ kind: 'gust', fromM: 20_000, toM: 40_000, worst: 65 }],
      worstAtM: [30_000],
      score: { score: 74, reasons: [{ kind: 'gust', points: 26 }], knownShare: 1 },
    },
    places: [],
    ...over,
  };
}

export const fakeTrip = (over: Partial<SavedTrip> = {}): SavedTrip => ({
  id: TRIP_ID,
  title: 'فومن تا رشت',
  createdAt: '2026-12-23T06:00:00.000Z',
  distanceM: 100_000,
  durationS: 7200,
  difficulty: 4.5,
  shareSlug: null,
  plan: fakePlan(),
  ...over,
});

export function memoryTrips(initial: SavedTrip[] = []): TripDisk {
  const trips = new Map(initial.map((t) => [t.id, t]));
  return {
    list: () => [...trips.values()],
    get: (id) => trips.get(id) ?? null,
    save: (t) => void trips.set(t.id, t),
    remove: (id) => void trips.delete(id),
    clear: () => trips.clear(),
  };
}
