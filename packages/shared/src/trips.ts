import { z } from 'zod';
import { latLonSchema } from './geo';

export const MAX_WAYPOINTS = 10;

export const tripOptionsSchema = z.object({
  preferCurvy: z.boolean().default(false),
  unpaved: z.enum(['any', 'avoid', 'prefer']).default('any'),
  /** «بدون بزرگراه». آزادراه is never an option: motorcycles are banned there. */
  avoidHighways: z.boolean().default(false),
  cruiseKph: z.number().min(40).max(140).default(100),
});
export type TripOptions = z.infer<typeof tripOptionsSchema>;

export const planTripBodySchema = z.object({
  /** start, stops, end */
  waypoints: z.array(latLonSchema).min(2).max(MAX_WAYPOINTS),
  options: tripOptionsSchema.prefault({}),
  /** a bike of the rider's garage, or `modelId` from the catalogue; neither = no fuel plan */
  bikeId: z.string().uuid().nullable().default(null),
  modelId: z.string().uuid().nullable().default(null),
  /** litres in the tank at the start; null = full */
  startFuelL: z.number().min(0).max(60).nullable().default(null),
  passengerKg: z.number().min(0).max(200).default(0),
  /** null = now */
  departAt: z.string().datetime({ offset: true }).nullable().default(null),
  /** which of the ranked alternatives to plan in full */
  pick: z.number().int().min(0).max(5).default(0),
});
export type PlanTripBody = z.input<typeof planTripBodySchema>;

/** [lon, lat], like GeoJSON */
const position = z.tuple([z.number(), z.number()]);
const nullableNumber = z.number().nullable();

/** Shown to the rider in plain words; every one of them limits what the plan can promise. */
export const planWarningSchema = z.enum([
  'mock_geometry',
  'mock_elevation',
  'mock_weather',
  'alternatives_not_supported',
  'avoid_unpaved_not_supported',
  'avoid_trunk_not_supported',
  'motorcycle_profile_not_supported',
  'elevation_unavailable',
  'weather_unavailable',
  'weather_beyond_forecast',
  'surface_unknown',
  /** neither the road data nor the routing service can tell whether آزادراه is on the route */
  'motorway_unchecked',
]);
export type PlanWarning = z.infer<typeof planWarningSchema>;

const alternativeSchema = z.object({
  distanceM: z.number(),
  durationS: z.number(),
  curvatureDegPerKm: z.number(),
  unpavedShare: nullableNumber,
  trunkShare: nullableNumber,
  geometry: z.array(position),
});

export const tripStationSchema = z.object({
  id: z.string(),
  name: z.string(),
  lat: z.number(),
  lon: z.number(),
  atM: z.number(),
  /** there and back; estimated as straight line × 1.4 («تخمینی») */
  detourM: z.number(),
  /** empty = unknown (D-012) */
  fuelTypes: z.array(z.string()),
});
export type TripStation = z.infer<typeof tripStationSchema>;

const maneuverSchema = z.object({
  type: z.string(),
  turnDeg: z.number().optional(),
  location: latLonSchema,
  distanceFromStartM: z.number(),
  roadName: z.string().optional(),
});

/** A new way to the destination for a rider who left the planned one; the options are the trip's. */
export const rerouteBodySchema = z.object({
  /** here, the stops still ahead, the destination */
  waypoints: z.array(latLonSchema).min(2).max(MAX_WAYPOINTS),
  options: tripOptionsSchema.prefault({}),
});
export type RerouteBody = z.input<typeof rerouteBodySchema>;

/** What navigation needs of a route, and nothing that costs another service a call. */
export const reroutedSchema = z.object({
  provider: z.string(),
  warnings: z.array(planWarningSchema),
  waypoints: z.array(latLonSchema),
  distanceM: z.number(),
  durationS: z.number(),
  geometry: z.array(position),
  maneuvers: z.array(maneuverSchema),
  profile: z.object({ distM: z.array(z.number()), etaS: z.array(z.number()) }),
});
export type Rerouted = z.infer<typeof reroutedSchema>;

const fuelStopPlanSchema = z.object({
  feasible: z.boolean(),
  problem: z.enum(['no_station_in_reach', 'start_below_reserve']).nullable(),
  stops: z.array(
    z.object({
      id: z.string(),
      atM: z.number(),
      detourM: z.number(),
      arrivalL: z.number(),
      fillL: z.number(),
    }),
  ),
  endL: nullableNumber,
  reserveAtM: nullableNumber,
  emptyAtM: nullableNumber,
});

export const tripPlanSchema = z.object({
  planId: z.string().uuid(),
  createdAt: z.string(),
  waypoints: z.array(latLonSchema),
  options: tripOptionsSchema,
  departAt: z.string(),
  arriveAt: z.string(),
  /** "mock" anywhere here means that part is not real; the app labels it */
  providers: z.object({
    routing: z.string(),
    elevation: z.string(),
    weather: z.string(),
    roadAttributes: z.string(),
  }),
  warnings: z.array(planWarningSchema),
  /** no_road_data → «ترجیح اعمال نشد» */
  preference: z.enum(['yes', 'partly', 'no_road_data', 'not_needed']),
  /** alternatives left out because they use آزادراه */
  droppedMotorway: z.number().int(),
  /** best first; `picked` is the one planned in full below */
  alternatives: z.array(alternativeSchema),
  picked: z.number().int(),

  distanceM: z.number(),
  /** our own riding-time estimate, without stops */
  durationS: z.number(),
  geometry: z.array(position),
  maneuvers: z.array(maneuverSchema),
  /** the route at regular distances: elevation chart, times, and fuel used so far */
  profile: z.object({
    distM: z.array(z.number()),
    etaS: z.array(z.number()),
    elevationM: z.array(z.number()).nullable(),
  }),
  elevation: z
    .object({
      gainM: z.number(),
      minM: z.number(),
      maxM: z.number(),
      maxGradePct: z.number(),
    })
    .nullable(),
  roads: z.object({
    /** share of the route with road data */
    knownShare: z.number(),
    unpavedShare: nullableNumber,
    trunkShare: nullableNumber,
    /** where road data exists at all */
    regions: z.array(z.object({ key: z.string(), nameFa: z.string() })),
  }),
  difficulty: z.object({
    score: z.number(),
    breakdown: z.array(
      z.object({
        key: z.string(),
        value: nullableNumber,
        sub: nullableNumber,
        weight: z.number(),
      }),
    ),
    unknown: z.array(z.string()),
  }),
  fuel: z
    .object({
      /** null = planned with a catalogue model */
      bikeId: z.string().nullable(),
      tankL: z.number(),
      reserveL: z.number(),
      startL: z.number(),
      calibrated: z.boolean(),
      paramSource: z.string(),
      lowL: z.number(),
      medianL: z.number(),
      highL: z.number(),
      per100: z.object({ low: z.number(), median: z.number(), high: z.number() }),
      /** high estimate used so far, at profile.distM; lets the phone re-plan stops offline */
      cumHighL: z.array(z.number()),
      stations: z.array(tripStationSchema),
      range: z.object({
        endL: z.number(),
        reserveAtM: nullableNumber,
        emptyAtM: nullableNumber,
        kmAfterRoute: z.number(),
      }),
      stops: fuelStopPlanSchema,
    })
    .nullable(),
  weather: z
    .object({
      fetchedAt: z.string(),
      points: z.array(
        z.object({
          lat: z.number(),
          lon: z.number(),
          atM: z.number(),
          etaAt: z.string(),
          tempC: nullableNumber,
          precipMm: nullableNumber,
          precipProbPct: nullableNumber,
          windKph: nullableNumber,
          gustKph: nullableNumber,
          windFromDeg: nullableNumber,
          visibilityM: nullableNumber,
        }),
      ),
      alerts: z.array(
        z.object({
          kind: z.enum(['gust', 'rain', 'ice', 'heat', 'fog']),
          fromM: z.number(),
          toM: z.number(),
          worst: z.number(),
        }),
      ),
      /** positions (atM) of the up to three worst points */
      worstAtM: z.array(z.number()),
      /** null = no forecast for this time */
      score: z
        .object({
          score: z.number(),
          reasons: z.array(z.object({ kind: z.string(), points: z.number() })),
          knownShare: z.number(),
        })
        .nullable(),
    })
    .nullable(),
  /** places near the route, for the offline trip */
  places: z.array(
    z.object({
      id: z.string(),
      categoryKey: z.string(),
      name: z.string(),
      lat: z.number(),
      lon: z.number(),
      atM: z.number(),
    }),
  ),
});
export type TripPlan = z.infer<typeof tripPlanSchema>;

export const saveTripBodySchema = z.object({
  planId: z.string().uuid(),
  title: z.string().trim().min(1).max(80),
});
export const tripSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  createdAt: z.string(),
  distanceM: z.number(),
  durationS: z.number(),
  difficulty: z.number(),
  shareSlug: z.string().nullable(),
});
export type TripSummary = z.infer<typeof tripSummarySchema>;
export const savedTripSchema = tripSummarySchema.extend({ plan: tripPlanSchema });
export type SavedTrip = z.infer<typeof savedTripSchema>;

/** What anyone with the link sees: the route, not the rider, bike, fuel or departure time. */
export const sharedTripSchema = tripPlanSchema
  .pick({
    waypoints: true,
    providers: true,
    warnings: true,
    distanceM: true,
    durationS: true,
    geometry: true,
    profile: true,
    elevation: true,
    roads: true,
    difficulty: true,
  })
  .extend({ title: z.string() });
export type SharedTrip = z.infer<typeof sharedTripSchema>;

/** Who the parts of a plan come from. Their licences ask us to say so; mocks have no source. */
export function planCreditsFa(plan: Pick<TripPlan, 'providers' | 'roads'>): string[] {
  const { routing, elevation, weather } = plan.providers;
  return [
    routing === 'neshan' && 'مسیر: نشان',
    weather === 'open-meteo' && 'هوا: Open-Meteo.com (CC BY 4.0)',
    elevation === 'open-meteo' && 'ارتفاع: Open-Meteo.com، Copernicus DEM GLO-90',
    plan.roads.knownShare > 0 && 'داده‌ی راه‌ها: © مشارکت‌کنندگان OpenStreetMap',
  ].filter((c) => c !== false);
}

/** Online place search, for points outside the maps on the phone. */
export const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
});
export const geocodeAnswerSchema = z.object({
  /** "mock" = made-up demo results, labelled in the app */
  provider: z.string(),
  hits: z.array(
    z.object({
      name: z.string(),
      region: z.string().nullable(),
      lat: z.number(),
      lon: z.number(),
    }),
  ),
});
export type GeocodeAnswer = z.infer<typeof geocodeAnswerSchema>;
