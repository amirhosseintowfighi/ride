import { requireNativeModule } from 'expo';

/**
 * Records GPS fixes to a text file, also with the screen off: a foreground service on Android,
 * background location on iOS. The file format is described in packages/ride/src/log.ts.
 * Paths have no file://.
 */
export interface RideTrackerNative {
  /** start, or go on after a pause; the texts are for the Android notification */
  start(path: string, title: string, text: string): Promise<void>;
  pause(path: string): Promise<void>;
  stop(path: string): Promise<void>;
  /** the recorder is alive, paused or not */
  isRunning(): Promise<boolean>;
  /** what was written after byte `offset`; `next` is the offset for the following call */
  read(path: string, offset: number): Promise<{ text: string; next: number }>;
}

export const rideTracker = (): RideTrackerNative =>
  requireNativeModule<RideTrackerNative>('RideTracker');
