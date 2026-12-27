import type { LatLon, TripPlan } from '@ride/shared';

export interface DraftPoint extends LatLon {
  name: string;
}
export interface Draft {
  points: DraftPoint[];
  /** the curated route the points came from; gone once they change */
  title: string | null;
  preferCurvy: boolean;
  avoidHighways: boolean;
  unpaved: 'any' | 'avoid' | 'prefer';
  passenger: boolean;
  /** "bike:<id>", "model:<id>"; '' = no fuel plan; null = not chosen yet */
  bike: string | null;
  eighths: number;
  /** day in Tehran and hour; null = now */
  depart: { day: string; hour: number } | null;
  plan: TripPlan | null;
}
export const EMPTY: Draft = {
  points: [],
  title: null,
  preferCurvy: false,
  avoidHighways: false,
  unpaved: 'any',
  passenger: false,
  bike: null,
  eighths: 8,
  depart: null,
  plan: null,
};

/** One draft per tab and starting page: it survives a reload and the way to the login page. */
const key = (page: string) => `trip-draft:1:${page}`;
export function loadDraft(page: string): Draft | null {
  try {
    const v = sessionStorage.getItem(key(page));
    return v ? { ...EMPTY, ...(JSON.parse(v) as Partial<Draft>) } : null;
  } catch {
    return null;
  }
}
export function keepDraft(page: string, draft: Draft) {
  try {
    sessionStorage.setItem(key(page), JSON.stringify(draft));
  } catch {
    // no room or not allowed: the draft then lives as long as the page
  }
}
export function dropDraft(page: string) {
  try {
    sessionStorage.removeItem(key(page));
  } catch {
    // see above
  }
}
