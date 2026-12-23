import type { OfflinePack } from '@ride/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { InstalledPack, PackDisk } from './disk';
import { downloadFile, PackError, type PackErrorCode } from './download';

export interface PackJob {
  state: 'downloading' | 'paused' | 'error';
  /** bytes on disk, of pack.bytes */
  bytes: number;
  error?: PackErrorCode;
}

export interface PackState {
  installed: InstalledPack[];
  /** by region key */
  jobs: Record<string, PackJob>;
  freeBytes: number;
  /** region the rider chose to see on the map */
  activeRegion: string | null;
  reload(): void;
  /** Starts, resumes, or updates to `pack`. Resolves when the job ends for any reason. */
  download(pack: OfflinePack): Promise<void>;
  /** bytes already on the phone from a download that never finished, e.g. the app was killed */
  unfinishedBytes(pack: OfflinePack): number;
  pause(regionKey: string): void;
  remove(regionKey: string): void;
  show(regionKey: string): void;
}

/** Kept free so finishing a download can't leave the phone unable to record a ride. */
const HEADROOM = 50 * 1024 * 1024;

export function createPackStore(o: {
  disk: PackDisk;
  baseUrl: string;
  fetchImpl?: typeof fetch;
  chunkBytes?: number;
}): StoreApi<PackState> {
  const { disk } = o;
  const running = new Map<string, { ctrl: AbortController; done: Promise<void> }>();
  return createStore<PackState>((set, get) => {
    const job = (key: string, j: PackJob | null) =>
      set((s) => {
        const jobs = { ...s.jobs };
        if (j) jobs[key] = j;
        else delete jobs[key];
        return { jobs };
      });
    const reload = () => set({ installed: disk.installed(), freeBytes: disk.freeBytes() });
    return {
      installed: [],
      jobs: {},
      freeBytes: 0,
      activeRegion: null,
      reload,
      async download(pack) {
        const key = pack.regionKey;
        const previous = running.get(key);
        if (previous && !previous.ctrl.signal.aborted) return;
        const ctrl = new AbortController();
        let finish = () => {};
        running.set(key, { ctrl, done: new Promise<void>((r) => (finish = r)) });
        await previous?.done; // «ادامه» right after «توقف»: let the old request wind down first
        // bytes of a version the server has since replaced can never be completed
        const usable = disk.installed().filter((i) => i.pack.regionKey === key);
        disk.remove(key, [pack.version, ...usable.map((i) => i.pack.version)]);
        let onDisk = disk.partialBytes(pack);
        job(key, { state: 'downloading', bytes: onDisk });
        try {
          if (pack.bytes - onDisk + HEADROOM > disk.freeBytes()) throw new PackError('no_space');
          let before = 0;
          for (const f of pack.files) {
            await downloadFile({
              url: `${o.baseUrl}${f.url}`,
              bytes: f.bytes,
              sha256: f.sha256,
              file: disk.partial(pack, f.name),
              signal: ctrl.signal,
              fetchImpl: o.fetchImpl,
              chunkBytes: o.chunkBytes,
              onProgress: (n) => {
                onDisk = before + n;
                if (!ctrl.signal.aborted) job(key, { state: 'downloading', bytes: onDisk });
              },
            });
            before += f.bytes;
          }
          disk.commit(pack);
          disk.remove(key, [pack.version]); // the old version stays usable until this moment
          job(key, null);
        } catch (e) {
          if (ctrl.signal.aborted) {
            // paused keeps the bytes; removed has already cleared the job
            if (get().jobs[key] && running.get(key)?.ctrl === ctrl)
              job(key, { state: 'paused', bytes: onDisk });
          } else {
            const error = e instanceof PackError ? e.code : 'server';
            job(key, { state: 'error', bytes: disk.partialBytes(pack), error });
          }
        } finally {
          if (running.get(key)?.ctrl === ctrl) running.delete(key);
          finish();
          reload();
        }
      },
      unfinishedBytes: (pack) =>
        get().installed.some((i) => i.pack.version === pack.version) ? 0 : disk.partialBytes(pack),
      pause(key) {
        const j = get().jobs[key];
        if (j) job(key, { ...j, state: 'paused' });
        running.get(key)?.ctrl.abort();
      },
      remove(key) {
        job(key, null);
        running.get(key)?.ctrl.abort();
        disk.remove(key);
        if (get().activeRegion === key) set({ activeRegion: null });
        reload();
      },
      show: (key) => set({ activeRegion: key }),
    };
  });
}

/** What the map shows: the rider's choice, else the pack they are in, else the first one. */
export function activePack(
  s: Pick<PackState, 'installed' | 'activeRegion'>,
  at?: { lat: number; lon: number } | null,
): InstalledPack | null {
  const chosen = s.installed.find((p) => p.pack.regionKey === s.activeRegion);
  if (chosen) return chosen;
  const here =
    at &&
    s.installed.find(({ pack: { bbox } }) => {
      return at.lon >= bbox[0] && at.lat >= bbox[1] && at.lon <= bbox[2] && at.lat <= bbox[3];
    });
  return here || (s.installed[0] ?? null);
}
