import { savedRideSchema, type SavedRide } from '@ride/ride';
import { Directory, File, Paths } from 'expo-file-system';
import { z } from 'zod';
import { plainPath } from '../packs/disk';

const activeSchema = z.object({
  id: z.string().uuid(),
  bikeId: z.string().uuid().nullable(),
  startedAt: z.number(),
});
export type ActiveRide = z.infer<typeof activeSchema>;

/** Rides live only on this phone: `<id>.log` is the full track, `<id>.json` what the screens show. */
export interface RideDisk {
  /** the ride being recorded, also after the app was killed */
  active(): ActiveRide | null;
  setActive(ride: ActiveRide | null): void;
  /** for the native recorder, without file:// */
  logPath(id: string): string;
  log(id: string): string;
  list(): SavedRide[];
  get(id: string): SavedRide | null;
  save(ride: SavedRide): void;
  remove(id: string): void;
  clear(): void;
}

export function createRideDisk(): RideDisk {
  const root = new Directory(Paths.document, 'rides');
  const active = new File(root, 'active.json');
  const json = (id: string) => new File(root, `${id}.json`);
  const log = (id: string) => new File(root, `${id}.log`);
  const read = <T>(f: File, schema: z.ZodType<T>): T | null => {
    try {
      return f.exists ? schema.parse(JSON.parse(f.textSync())) : null;
    } catch {
      return null; // cut short, or from another app version
    }
  };
  const write = (f: File, value: unknown) => {
    if (!root.exists) root.create({ intermediates: true });
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify(value));
  };
  const drop = (f: File) => {
    if (f.exists) f.delete();
  };
  return {
    active: () => read(active, activeSchema),
    setActive: (ride) => (ride ? write(active, ride) : drop(active)),
    logPath: (id) => plainPath(log(id).uri),
    log: (id) => (log(id).exists ? log(id).textSync() : ''),
    list: () =>
      (root.exists ? root.list() : [])
        .filter(
          (x): x is File => x instanceof File && x.name.endsWith('.json') && x.name !== active.name,
        )
        .flatMap((f) => read(f, savedRideSchema) ?? [])
        .sort((a, b) => b.startedAt - a.startedAt),
    get: (id) => read(json(id), savedRideSchema),
    save: (ride) => write(json(ride.id), ride),
    remove(id) {
      drop(json(id));
      drop(log(id));
    },
    clear: () => {
      if (root.exists) root.delete();
    },
  };
}
