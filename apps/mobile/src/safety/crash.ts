import { CrashDetector } from '@ride/ride';
import { Accelerometer } from 'expo-sensors';
import { File, Paths } from 'expo-file-system';
import type { StoreApi } from 'zustand/vanilla';
import type { RecorderState } from '../rides/recorder';

/** The phone's accelerometer, in g. */
export interface ShakeSensor {
  watch(cb: (g: number) => void): () => void;
}
export const shakeSensor: ShakeSensor = {
  watch(cb) {
    Accelerometer.setUpdateInterval(20);
    const sub = Accelerometer.addListener(({ x, y, z }) => cb(Math.hypot(x, y, z)));
    return () => sub.remove();
  },
};

/** Off until the rider switches it on: it is an experiment (docs/manual-tests/M5.md). */
export interface CrashSetting {
  enabled(): boolean;
  set(on: boolean): void;
}
export function createCrashSetting(): CrashSetting {
  const file = new File(Paths.document, 'crash-detection-on');
  return {
    enabled: () => file.exists,
    set(on) {
      if (on && !file.exists) file.create();
      if (!on && file.exists) file.delete();
    },
  };
}

/** Watches while a ride is being recorded. Android gives no sensor data once the app is hidden. */
export function watchForCrash(
  recorder: StoreApi<RecorderState>,
  sensor: ShakeSensor,
  onCrash: () => void,
): () => void {
  const detector = new CrashDetector();
  const riding = recorder.subscribe(({ last }, before) => {
    if (last && last !== before.last && last.speed !== null) detector.speed(Date.now(), last.speed);
  });
  const shaking = sensor.watch((g) => {
    const { active, stats } = recorder.getState();
    if (active && stats?.phase !== 'paused' && detector.motion(Date.now(), g)) onCrash();
  });
  return () => {
    riding();
    shaking();
  };
}
