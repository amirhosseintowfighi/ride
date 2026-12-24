import type { SavedRide } from '@ride/ride';
import type { RideTrackerNative } from '../modules/ride-tracker';
import type { ActiveRide, RideDisk } from '../src/rides/disk';

/** A recorder whose log is written by the test. */
export function fakeTracker() {
  const logs = new Map<string, string>();
  const state = { running: false };
  const append = (path: string, line: string) => logs.set(path, `${logs.get(path) ?? ''}${line}\n`);
  const native: RideTrackerNative = {
    start: jest.fn(async (path) => {
      append(path, `R ${Date.now()}`);
      state.running = true;
    }),
    pause: jest.fn(async (path) => void append(path, `P ${Date.now()}`)),
    stop: jest.fn(async (path) => {
      append(path, `E ${Date.now()}`);
      state.running = false;
    }),
    isRunning: jest.fn(async () => state.running),
    read: jest.fn(async (path, offset) => {
      const text = (logs.get(path) ?? '').slice(offset);
      return { text, next: offset + text.length };
    }),
  };
  return { native, logs, append, state };
}

export function memoryRides(logs = new Map<string, string>()): RideDisk {
  const saved = new Map<string, SavedRide>();
  let active: ActiveRide | null = null;
  const logPath = (id: string) => `/rides/${id}.log`;
  return {
    active: () => active,
    setActive: (a) => void (active = a),
    logPath,
    log: (id) => logs.get(logPath(id)) ?? '',
    list: () => [...saved.values()].sort((a, b) => b.startedAt - a.startedAt),
    get: (id) => saved.get(id) ?? null,
    save: (r) => void saved.set(r.id, r),
    remove: (id) => {
      saved.delete(id);
      logs.delete(logPath(id));
    },
    clear: () => {
      saved.clear();
      logs.clear();
      active = null;
    },
  };
}

/** `seconds` of riding north at `mps`, one fix a second; climbs a little */
export const fixes = (t0: number, seconds: number, mps = 20, from = 0) =>
  Array.from({ length: seconds }, (_, i) => {
    const m = from + i * mps;
    return `F ${t0 + i * 1000} ${(36 + m / 111_195).toFixed(6)} 51.000000 ${(1000 + m / 50).toFixed(1)} 4.0 ${mps.toFixed(2)} 0.0`;
  });
