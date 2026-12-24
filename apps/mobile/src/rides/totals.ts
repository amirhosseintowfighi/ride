import type { SavedRide } from '@ride/ride';
import { IRAN_UTC_OFFSET_MINUTES } from '@ride/shared';
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';
import type { Api } from '../api/endpoints';
import { serial } from '../serial';

const stateSchema = z.object({
  /** null: not asked yet */
  share: z.boolean().nullable(),
  sent: z.array(z.string()),
  /** the rider changed their mind; the server still has to hear it */
  forget: z.boolean(),
});
export type TotalsState = z.infer<typeof stateSchema>;
export interface TotalsDisk {
  load(): TotalsState;
  save(s: TotalsState): void;
  clear(): void;
}
const EMPTY: TotalsState = { share: null, sent: [], forget: false };

export function memoryTotals(s: TotalsState = EMPTY): TotalsDisk {
  return { load: () => s, save: (n) => void (s = n), clear: () => void (s = EMPTY) };
}
export function createTotalsDisk(): TotalsDisk {
  const file = new File(Paths.document, 'totals.json');
  return {
    load() {
      try {
        return file.exists ? stateSchema.parse(JSON.parse(file.textSync())) : EMPTY;
      } catch {
        return EMPTY; // asks again rather than sending without a yes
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

const tehranDay = (t: number) =>
  new Date(t + IRAN_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);

/** Day, distance and moving time of each ride, from riders who said yes. Never a position. */
export const flushTotals = (disk: TotalsDisk, rides: readonly SavedRide[], api: Sender) =>
  serial(disk, () => send(disk, rides, api));

type Sender = Pick<Api, 'putRideTotals' | 'forgetRideTotals'>;
async function send(disk: TotalsDisk, rides: readonly SavedRide[], api: Sender): Promise<void> {
  try {
    if (disk.load().forget) {
      await api.forgetRideTotals();
      disk.save({ ...disk.load(), sent: [], forget: false });
    }
    for (const r of rides) {
      const s = disk.load();
      if (!s.share) return;
      if (s.sent.includes(r.id)) continue;
      await api.putRideTotals(r.id, {
        day: tehranDay(r.startedAt),
        distanceM: Math.round(r.distanceM),
        movingS: Math.round(r.movingS),
      });
      disk.save({ ...disk.load(), sent: [...disk.load().sent, r.id] });
    }
  } catch {
    // no network: the next start of the app tries again
  }
}
