import { offlinePackSchema, type OfflinePack } from '@ride/shared';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import type { PartialFile } from './download';

export interface InstalledPack {
  pack: OfflinePack;
  /** absolute folder path without file://, as MapLibre and SQLite want it */
  path: string;
}

/** Where packs live. `packs/<region>/<version>/`; `pack.json` is written last and means "complete". */
export interface PackDisk {
  installed(): InstalledPack[];
  partial(pack: OfflinePack, fileName: string): PartialFile;
  commit(pack: OfflinePack): void;
  /** removes a region's versions, except the ones in `keep` */
  remove(regionKey: string, keep?: string[]): void;
  /** bytes of a not-yet-complete version, 0 when there is none */
  partialBytes(pack: OfflinePack): number;
  freeBytes(): number;
}

const MARKER = 'pack.json';
const plainPath = (uri: string) =>
  decodeURIComponent(uri.replace(/^file:\/\//, '')).replace(/\/$/, '');

export function createPackDisk(): PackDisk {
  const root = new Directory(Paths.document, 'packs');
  const dirOf = (p: OfflinePack) => new Directory(root, p.regionKey, p.version);
  const dirs = (d: Directory) =>
    d.exists ? d.list().filter((x): x is Directory => x instanceof Directory) : [];

  return {
    installed: () =>
      dirs(root).flatMap((region) =>
        dirs(region).flatMap((dir) => {
          const marker = new File(dir, MARKER);
          if (!marker.exists) return [];
          try {
            const pack = offlinePackSchema.parse(JSON.parse(marker.textSync()));
            return [{ pack, path: plainPath(dir.uri) }];
          } catch {
            return []; // unreadable marker: treat as not installed, a new download repairs it
          }
        }),
      ),
    partial(pack, fileName) {
      const dir = dirOf(pack);
      const file = new File(dir, fileName);
      return {
        size: () => (file.exists ? file.size : 0),
        append(bytes) {
          if (!dir.exists) dir.create({ intermediates: true });
          if (!file.exists) file.create();
          const h = file.open(FileMode.Append);
          try {
            h.writeBytesSync(bytes);
          } finally {
            h.close();
          }
        },
        read(offset, length) {
          const h = file.open(FileMode.ReadOnly);
          try {
            h.offset = offset;
            return h.readBytesSync(length);
          } finally {
            h.close();
          }
        },
        remove: () => file.exists && file.delete(),
      };
    },
    // writeSync: write() is async, and the caller deletes the old version right after this returns
    commit: (pack) => new File(dirOf(pack), MARKER).writeSync(JSON.stringify(pack)),
    remove(regionKey, keep = []) {
      const region = new Directory(root, regionKey);
      if (!region.exists) return;
      if (!keep.length) return region.delete();
      for (const d of dirs(region)) if (!keep.includes(d.name)) d.delete();
    },
    partialBytes: (pack) =>
      pack.files.reduce((n, f) => {
        const file = new File(dirOf(pack), f.name);
        return n + (file.exists ? file.size : 0);
      }, 0),
    freeBytes: () => Paths.availableDiskSpace,
  };
}
