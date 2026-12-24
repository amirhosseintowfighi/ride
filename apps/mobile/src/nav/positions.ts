import { LocationManager, type GeolocationPosition } from '@maplibre/maplibre-react-native';
import type { Reading } from '@ride/nav';

export interface Positions {
  /** ask for the exact position; false = the rider said no */
  allow(): Promise<boolean>;
  watch(cb: (r: Reading) => void): () => void;
}

export const gpsPositions: Positions = {
  allow: () => LocationManager.requestPermissions(),
  watch(cb) {
    const listener = ({ coords }: GeolocationPosition) =>
      cb({
        lat: coords.latitude,
        lon: coords.longitude,
        // our own clock: GPS time can be off, and a lost signal is measured against ours
        t: Date.now(),
        speedMps: coords.speed ?? null,
        headingDeg: coords.heading ?? null,
        accuracyM: coords.accuracy ?? null,
      });
    LocationManager.addListener(listener);
    return () => LocationManager.removeListener(listener);
  },
};
