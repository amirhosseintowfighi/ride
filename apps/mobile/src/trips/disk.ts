import { savedTripSchema, type SavedTrip } from '@ride/shared';
import { Directory, File, Paths } from 'expo-file-system';

/** Saved trips on the phone, whole, so they open without a network. One file per trip. */
export interface TripDisk {
  list(): SavedTrip[];
  get(id: string): SavedTrip | null;
  save(trip: SavedTrip): void;
  remove(id: string): void;
  clear(): void;
}

export function createTripDisk(): TripDisk {
  const root = new Directory(Paths.document, 'trips');
  const fileOf = (id: string) => new File(root, `${id}.json`);
  const read = (f: File): SavedTrip | null => {
    try {
      return savedTripSchema.parse(JSON.parse(f.textSync()));
    } catch {
      return null; // cut short or from another app version: the account still has it
    }
  };
  return {
    list: () =>
      (root.exists ? root.list() : [])
        .filter((x): x is File => x instanceof File && x.name.endsWith('.json'))
        .flatMap((f) => read(f) ?? [])
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    get: (id) => (fileOf(id).exists ? read(fileOf(id)) : null),
    save(trip) {
      if (!root.exists) root.create({ intermediates: true });
      const file = fileOf(trip.id);
      if (!file.exists) file.create();
      file.writeSync(JSON.stringify(trip));
    },
    remove(id) {
      const file = fileOf(id);
      if (file.exists) file.delete();
    },
    clear: () => {
      if (root.exists) root.delete();
    },
  };
}
