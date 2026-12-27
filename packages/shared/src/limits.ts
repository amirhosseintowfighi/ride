import { z } from 'zod';

/** Numbers that staff set in the admin (D-062). One row in the database; this is what counts without it. */
export const limitsSchema = z.object({
  /** marks in one answer: a list of results, a view of the map */
  maxPerAnswer: z.number().int().min(0).max(20),
  /** marks among the first three results of a list */
  maxInTop3: z.number().int().min(0).max(3),
  /** campaigns that run or wait at the same time in one region */
  maxPerRegion: z.number().int().min(0).max(1000),
  /** open requests about places, per business */
  maxOpenClaims: z.number().int().min(1).max(50),
  /** planning without an account: per address in ten minutes, and all of them together in an hour */
  visitorPlansPer10Min: z.number().int().min(1).max(1000),
  visitorPlansPerHour: z.number().int().min(1).max(100_000),
});
export type Limits = z.infer<typeof limitsSchema>;
export const DEFAULT_LIMITS: Limits = {
  maxPerAnswer: 3,
  maxInTop3: 1,
  maxPerRegion: 20,
  maxOpenClaims: 5,
  visitorPlansPer10Min: 20,
  visitorPlansPerHour: 600,
};
