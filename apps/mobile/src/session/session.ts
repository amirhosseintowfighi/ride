import type { Me } from '@ride/shared';
import { create } from 'zustand';
import type { Api } from '../api/endpoints';

/**
 * Session lifecycle (D-029, docs/OFFLINE-SESSION.md):
 * - `booting`: reading the stored refresh token
 * - `signedOut`: no token, or the API rejected it
 * - `online`: the token was rotated in this run; API calls work
 * - `offline`: a token is stored, but the API couldn't be reached to confirm it. The rider gets
 *   the offline features and is NEVER sent to sign-in just for being out of coverage.
 *   `reconcile()` confirms the session once the API answers again.
 */
export type SessionStatus = 'booting' | 'signedOut' | 'online' | 'offline';

interface SessionState {
  status: SessionStatus;
  set: (status: SessionStatus) => void;
}

export const useSession = create<SessionState>((set) => ({
  status: 'booting',
  set: (status) => set({ status }),
}));

export type MeSink = (me: Me) => void;

/**
 * Restore the session at launch, or confirm it after an offline stretch.
 * Only a refusal from the API (`rejected`) signs the rider out. A network failure or server error
 * keeps (or puts) them in offline mode.
 */
export async function reconcileSession(api: Api, onMe: MeSink): Promise<SessionStatus> {
  const { set } = useSession.getState();
  const r = await api.client.refresh();
  if (r === 'none' || r === 'rejected') {
    set('signedOut');
    return 'signedOut';
  }
  if (r === 'unreachable') {
    set('offline');
    return 'offline';
  }
  try {
    onMe(await api.me());
  } catch {
    // tokens are fresh but /me failed (flaky link): stay usable offline, retry later
    set('offline');
    return 'offline';
  }
  set('online');
  return 'online';
}

export const needsOnboarding = (me: Me) =>
  me.weightKg === null || me.emergencyContacts.length === 0;
