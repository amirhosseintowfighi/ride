import type { SavedRide } from '@ride/ride';
import { fuelLogBodySchema, type FuelLogBody, type FuelLogs } from '@ride/shared';
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';
import type { Api } from '../api/endpoints';
import { ApiError } from '../api/client';
import { uuid } from '../uuid';

const stateSchema = z.object({
  /** logged on the phone, not yet in the account */
  pending: z.array(
    z.object({
      id: z.string(),
      bikeId: z.string(),
      body: fuelLogBodySchema,
      /** the account said no; the rider decides */
      refused: z.boolean().default(false),
    }),
  ),
  /** time of the newest fill-up per bike */
  last: z.record(z.string(), z.string()),
  /** how much of each ride earlier fill-ups have used: a stop for petrol is mostly mid-ride */
  counted: z.record(z.string(), z.object({ km: z.number(), litres: z.number() })),
});
export type FillState = z.infer<typeof stateSchema>;
export interface FillDisk {
  load(): FillState;
  save(s: FillState): void;
  clear(): void;
}
const EMPTY: FillState = { pending: [], last: {}, counted: {} };

export function memoryFills(): FillDisk {
  let s = EMPTY;
  return { load: () => s, save: (n) => void (s = n), clear: () => void (s = EMPTY) };
}
export function createFillDisk(): FillDisk {
  const file = new File(Paths.document, 'fills.json');
  return {
    load() {
      try {
        return file.exists ? stateSchema.parse(JSON.parse(file.textSync())) : EMPTY;
      } catch {
        return EMPTY;
      }
    },
    save(s) {
      if (!file.exists) file.create();
      file.writeSync(JSON.stringify(s));
    },
    clear: () => {
      if (file.exists) file.delete();
    },
  };
}

/** a saved ride, or the one being recorded as far as it got */
export interface RiddenFuel {
  id: string;
  bikeId: string | null;
  startedAt: number;
  km: number;
  /** by the plain model */
  litres: number;
}
export const riddenFuel = (rides: readonly SavedRide[]): RiddenFuel[] =>
  rides.flatMap((r) =>
    r.fuel
      ? {
          id: r.id,
          bikeId: r.bikeId,
          startedAt: r.startedAt,
          km: r.distanceM / 1000,
          litres: r.fuel.modelL,
        }
      : [],
  );

/** Logs a fill-up with what the phone recorded since the one before (PLAN §4, calibration). */
export function addFill(
  disk: FillDisk,
  rides: readonly RiddenFuel[],
  bikeId: string,
  input: Pick<FuelLogBody, 'liters' | 'odometerKm' | 'fullTank'>,
  /** newest fill-up the account knows; another phone may have logged it */
  accountLast: string | null,
  now = new Date(),
): void {
  const s = disk.load();
  const since = Math.max(
    ...[s.last[bikeId], accountLast].map((x) => (x ? Date.parse(x) : -Infinity)),
  );
  const mine = rides.filter(
    (r) => r.bikeId === bikeId && (r.startedAt > since || r.id in s.counted),
  );
  const rest = (r: RiddenFuel, key: 'km' | 'litres') =>
    Math.max(0, r[key] - (s.counted[r.id]?.[key] ?? 0));
  const at = now.toISOString();
  const body = {
    ...input,
    at,
    recordedKm: mine.reduce((sum, r) => sum + rest(r, 'km'), 0),
    recordedL: mine.reduce((sum, r) => sum + rest(r, 'litres'), 0),
  };
  disk.save({
    pending: [...s.pending, { id: uuid(), bikeId, body, refused: false }],
    last: { ...s.last, [bikeId]: at },
    counted: {
      ...s.counted,
      ...Object.fromEntries(mine.map((r) => [r.id, { km: r.km, litres: r.litres }])),
    },
  });
}

/** Sends what is waiting, oldest first. Repeating is safe: every fill-up keeps its id. */
export async function flushFills(
  disk: FillDisk,
  api: Pick<Api, 'putFuelLog'>,
): Promise<FuelLogs | null> {
  let answer: FuelLogs | null = null;
  for (const fill of disk.load().pending) {
    let refused = false;
    try {
      answer = await api.putFuelLog(fill.bikeId, fill.id, fill.body);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      refused = [400, 404, 409, 422].includes(status);
      if (!refused) return answer; // no network: later
    }
    // read again: the rider may have logged another one meanwhile
    const s = disk.load();
    disk.save({
      ...s,
      pending: refused
        ? s.pending.map((p) => (p.id === fill.id ? { ...p, refused } : p))
        : s.pending.filter((p) => p.id !== fill.id),
    });
  }
  return answer;
}
