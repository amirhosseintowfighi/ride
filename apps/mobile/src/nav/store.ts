import { create } from 'zustand';

/**
 * Minimal stack navigator state (D-026): M1 has a handful of setup screens, so we avoid a
 * navigation library for now. Android back pops (see App.tsx). Revisit when the map/ride
 * screens arrive (M2), where a real navigator earns its dependency.
 */
export type Route =
  | { name: 'phone' }
  | { name: 'code'; phoneE164: string; resendAfterS: number }
  | { name: 'profile'; onboarding: boolean }
  | { name: 'garage'; onboarding: boolean }
  | { name: 'bikeForm'; bikeId?: string }
  | { name: 'home' }
  | { name: 'spike' };

interface NavState {
  stack: Route[];
  push: (r: Route) => void;
  replace: (r: Route) => void;
  reset: (r: Route) => void;
  /** returns false when already at the root */
  pop: () => boolean;
}

export const useNav = create<NavState>((set, get) => ({
  stack: [{ name: 'phone' }],
  push: (r) => set((s) => ({ stack: [...s.stack, r] })),
  replace: (r) => set((s) => ({ stack: [...s.stack.slice(0, -1), r] })),
  reset: (r) => set({ stack: [r] }),
  pop: () => {
    if (get().stack.length <= 1) return false;
    set((s) => ({ stack: s.stack.slice(0, -1) }));
    return true;
  },
}));

export const currentRoute = (s: NavState) => s.stack[s.stack.length - 1]!;
