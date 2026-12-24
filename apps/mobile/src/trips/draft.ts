import type { LatLon, TripPlan } from '@ride/shared';
import { create } from 'zustand';

export interface DraftPoint extends LatLon {
  name: string;
}
interface Draft {
  points: DraftPoint[];
  /** the curated route these points came from; gone once the points change */
  title: string | null;
  preferCurvy: boolean;
  unpaved: 'any' | 'avoid' | 'prefer';
  avoidHighways: boolean;
  passenger: boolean;
  /** null = the first bike */
  bikeId: string | null;
  /** fuel in the tank, in eighths */
  eighths: number;
  /** hours from now */
  departInH: number;
  plan: TripPlan | null;
}
const EMPTY: Draft = {
  points: [],
  title: null,
  preferCurvy: false,
  unpaved: 'any',
  avoidHighways: false,
  passenger: false,
  bikeId: null,
  eighths: 8,
  departInH: 0,
  plan: null,
};

/** The trip being planned. Survives leaving the screen, e.g. to download a map. */
export const useDraft = create<
  Draft & {
    set(patch: Partial<Draft>): void;
    setPoints(points: DraftPoint[], title?: string): void;
    reset(): void;
  }
>((set) => ({
  ...EMPTY,
  set: (patch) => set(patch),
  setPoints: (points, title) => set({ points, title: title ?? null, plan: null }),
  reset: () => set(EMPTY),
}));
