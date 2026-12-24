import type { CalibrationUse, FuelBike, Load } from '@ride/models';
import {
  LogReader,
  blockFuelL,
  rideFuel,
  summarize,
  type RideStats,
  type SavedRide,
  type TrackPoint,
} from '@ride/ride';
import { formatJalaliDate, formatTehranTime } from '@ride/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { RideTrackerNative } from '../../modules/ride-tracker';
import { uuid } from '../uuid';
import type { ActiveRide, RideDisk } from './disk';

export interface RideFuelContext {
  bike: FuelBike;
  load: Load;
  calibration: CalibrationUse;
}

export interface RecorderState {
  active: ActiveRide | null;
  stats: RideStats | null;
  /** newest fix, also a vague one: SOS wants it */
  last: TrackPoint | null;
  /** litres so far by the plain model, without the personal factor; null = no bike */
  liveL: number | null;
  /** a forgotten ride that ended by itself */
  autoSavedId: string | null;
  /** the last recording ended without any movement, so there was nothing to save */
  endedEmpty: boolean;
  start(bikeId: string | null): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  /** null: the bike never moved, nothing was saved */
  finish(): Promise<SavedRide | null>;
  /** reads what the native recorder has written since */
  sync(): Promise<void>;
  /** once per app start */
  restore(): Promise<void>;
  /** sign-out: stops and forgets the ride being recorded */
  discard(): Promise<void>;
}

const NOTICE = ['ثبت سفر', 'رکاب دارد مسیرت را ثبت می‌کند.'] as const;
const titleOf = (t: number) =>
  `سفر ${formatJalaliDate(new Date(t))}، ساعت ${formatTehranTime(new Date(t))}`;

/**
 * The native service only writes a log; all numbers come from reading it here. So the app can be
 * closed or killed during a ride, and catches up when it is opened again.
 */
export function createRecorder({
  native,
  disk,
  fuelContext,
}: {
  native: () => RideTrackerNative;
  disk: RideDisk;
  /** the bike as the phone knows it, without a network */
  fuelContext: (bikeId: string | null) => RideFuelContext | null;
}): StoreApi<RecorderState> {
  let reader = new LogReader();
  let offset = 0;
  let blocks = 0;
  let reading: Promise<void> | null = null;

  return createStore<RecorderState>((set, get) => {
    const path = () => disk.logPath(get().active!.id);

    const open = (active: ActiveRide | null) => {
      reader = new LogReader();
      offset = 0;
      blocks = 0;
      set({ active, stats: null, last: null, liveL: null });
    };

    const read = async () => {
      const { active } = get();
      if (!active) return;
      for (;;) {
        const { text, next } = await native().read(disk.logPath(active.id), offset);
        if (!text) break;
        offset = next;
        reader.push(text);
      }
      reader.engine.tick(Date.now());
      const stats = reader.engine.stats(Date.now());
      const fuel = fuelContext(active.bikeId);
      let liveL = fuel ? (get().liveL ?? 0) : null;
      if (fuel)
        for (; blocks < stats.blocks.length; blocks++)
          liveL! += blockFuelL(
            stats.blocks[blocks]!,
            stats.blocks[blocks - 1],
            fuel.bike,
            fuel.load,
          );
      set({ stats, last: reader.last, liveL });
    };
    /** one reader at a time, or lines would be counted twice */
    const catchUp = () => (reading ??= read().finally(() => (reading = null)));

    const save = async (): Promise<SavedRide | null> => {
      const { active } = get();
      if (!active) return null;
      await native().stop(path());
      await reading;
      await catchUp();
      const stats = reader.engine.stats();
      const fuel = fuelContext(active.bikeId);
      const ride = summarize(
        { id: active.id, bikeId: active.bikeId, title: titleOf(active.startedAt) },
        stats,
        fuel && rideFuel(stats.blocks, fuel.bike, fuel.load, fuel.calibration),
      );
      if (ride) disk.save(ride);
      else disk.remove(active.id);
      disk.setActive(null);
      open(null);
      set({ endedEmpty: !ride });
      return ride;
    };
    let saving: Promise<SavedRide | null> | null = null;
    const finish = () => (saving ??= save().finally(() => (saving = null)));

    return {
      active: null,
      stats: null,
      last: null,
      liveL: null,
      autoSavedId: null,
      endedEmpty: false,
      async start(bikeId) {
        if (get().active) return;
        const active = { id: uuid(), bikeId, startedAt: Date.now() };
        disk.setActive(active);
        open(active);
        set({ autoSavedId: null, endedEmpty: false });
        try {
          await native().start(path(), ...NOTICE);
        } catch (e) {
          disk.setActive(null);
          open(null);
          throw e;
        }
      },
      async pause() {
        if (!get().active) return;
        await native().pause(path());
        await reading;
        await catchUp();
      },
      async resume() {
        if (!get().active) return;
        await native().start(path(), ...NOTICE);
        await reading;
        await catchUp();
      },
      finish,
      async sync() {
        if (!get().active || saving) return;
        await catchUp();
        const over = reader.ended || get().stats?.phase === 'finished';
        if (!over || !get().active) return;
        const ride = await finish();
        if (ride) set({ autoSavedId: ride.id });
      },
      async restore() {
        const active = disk.active();
        if (!active || get().active) return;
        open(active);
        await get().sync();
        if (!get().active || get().stats?.phase === 'paused') return;
        // Always, also if it runs: a recorder that Android restarted from the background gets no GPS
        // there. Started from the open app it does. If fixes are missing, the ride has a gap.
        await native().start(path(), ...NOTICE);
      },
      async discard() {
        const { active } = get();
        if (!active) return;
        await native().stop(path());
        await reading;
        disk.setActive(null);
        disk.remove(active.id);
        open(null);
      },
    };
  });
}
