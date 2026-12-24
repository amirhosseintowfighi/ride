import {
  predictFuel,
  segmentFuelL,
  type CalibrationUse,
  type FuelBike,
  type FuelSegment,
  type Load,
} from '@ride/models';
import { z } from 'zod';
import type { RideBlock, RideStats, TrackPoint } from './engine';

const MAX_GRADE_PCT = 15;

/**
 * A recorded block for the fuel model. The real weather and surface are not known afterwards, so it
 * counts as 15 °C, no wind, asphalt.
 */
function toSegment(b: RideBlock, before: RideBlock | undefined): FuelSegment {
  const v = b.lengthM / Math.max(b.seconds, 1);
  // the model works with the speeds at both ends; keep their mean equal to the real average
  const half = Math.max(-0.9 * v, Math.min(0.9 * v, (b.v1 - b.v0) / 2));
  const rise = b.altM !== null && before?.altM != null ? b.altM - before.altM : 0;
  const grade = (rise / b.lengthM) * 100;
  return {
    lengthM: b.lengthM,
    v0: v - half,
    v1: v + half,
    gradePct: Math.max(-MAX_GRADE_PCT, Math.min(MAX_GRADE_PCT, grade)),
    altitudeM: b.altM ?? 0,
    tempC: 15,
    headwindMs: 0,
    surface: 'unknown',
  };
}

/** Litres of one block without the personal factor, for the live number. */
export const blockFuelL = (
  b: RideBlock,
  before: RideBlock | undefined,
  bike: FuelBike,
  load: Load,
): number => segmentFuelL(bike, load, toSegment(b, before));

export const rideFuelSchema = z.object({
  lowL: z.number(),
  midL: z.number(),
  highL: z.number(),
  /** the model without the personal factor: what calibration compares fill-ups with */
  modelL: z.number(),
  calibrated: z.boolean(),
});
export type RideFuel = z.infer<typeof rideFuelSchema>;

export function rideFuel(
  blocks: readonly RideBlock[],
  bike: FuelBike,
  load: Load,
  calibration?: CalibrationUse,
): RideFuel | null {
  if (!blocks.length) return null;
  const segments = blocks.map((b, i) => toSegment(b, blocks[i - 1]));
  const p = predictFuel({
    bike,
    load,
    segments,
    calibration,
    // a day of riding is thousands of blocks; fewer samples keep a phone under a second
    samples: Math.round(Math.max(40, Math.min(200, 200_000 / segments.length))),
  });
  return {
    lowL: p.lowL,
    midL: p.medianL,
    highL: p.highL,
    modelL: segments.reduce((sum, s) => sum + segmentFuelL(bike, load, s), 0),
    calibrated: p.calibrated,
  };
}

/** What the list, the ride screen and the picture need. The full track stays in the log file. */
export const savedRideSchema = z.object({
  id: z.string().uuid(),
  bikeId: z.string().uuid().nullable(),
  title: z.string(),
  /** milliseconds */
  startedAt: z.number(),
  endedAt: z.number(),
  distanceM: z.number(),
  elapsedS: z.number(),
  movingS: z.number(),
  avgKph: z.number().nullable(),
  maxKph: z.number().nullable(),
  gainM: z.number().nullable(),
  minAltM: z.number().nullable(),
  maxAltM: z.number().nullable(),
  gaps: z.number().int(),
  gapM: z.number(),
  /** [lon, lat], split where the GPS was lost */
  lines: z.array(z.array(z.tuple([z.number(), z.number()]))),
  profile: z.object({ distM: z.array(z.number()), elevationM: z.array(z.number()) }).nullable(),
  fuel: rideFuelSchema.nullable(),
});
export type SavedRide = z.infer<typeof savedRideSchema>;

const LINE_POINTS = 800;
const PROFILE_POINTS = 300;

/** every n-th item, always with the first and the last */
function thin<T>(items: readonly T[], every: number): T[] {
  return items.filter((_, i) => i % every === 0 || i === items.length - 1);
}
const lonLat = (p: TrackPoint): [number, number] => [
  Number(p.lon.toFixed(5)),
  Number(p.lat.toFixed(5)),
];

export function summarize(
  ride: { id: string; bikeId: string | null; title: string },
  stats: RideStats,
  fuel: RideFuel | null,
): SavedRide | null {
  if (stats.startedAt === null || stats.endedAt === null || stats.distanceM === 0) return null;
  const count = stats.segments.reduce((n, s) => n + s.length, 0);
  const every = Math.ceil(count / LINE_POINTS);
  const heights = stats.blocks.filter((b) => b.altM !== null);
  const profile = thin(heights, Math.max(1, Math.ceil(heights.length / PROFILE_POINTS)));
  return {
    ...ride,
    startedAt: stats.startedAt,
    endedAt: stats.endedAt,
    distanceM: stats.distanceM,
    elapsedS: stats.elapsedS,
    movingS: stats.movingS,
    avgKph: stats.avgKph,
    maxKph: stats.maxKph,
    gainM: stats.gainM,
    minAltM: stats.minAltM,
    maxAltM: stats.maxAltM,
    gaps: stats.gaps,
    gapM: stats.gapM,
    lines: stats.segments.map((s) => thin(s, every).map(lonLat)),
    profile:
      profile.length > 1
        ? {
            distM: profile.map((b) => Math.round(b.toM)),
            elevationM: profile.map((b) => Math.round(b.altM!)),
          }
        : null,
    fuel,
  };
}
