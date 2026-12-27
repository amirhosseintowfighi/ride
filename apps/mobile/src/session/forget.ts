import type { AppDeps } from '../AppContext';
import { useDraft } from '../trips/draft';
import { useSession } from './session';

/** Everything of the rider on this phone, after signing out or deleting the account. Maps stay. */
export async function forgetRider(deps: AppDeps): Promise<void> {
  await deps.recorder.getState().discard();
  await deps.cache.clear();
  deps.trips.clear();
  deps.rides.clear();
  deps.fills.clear();
  deps.hazards.clear();
  deps.totals.clear();
  deps.share.clear();
  useDraft.getState().reset();
  deps.queryClient.clear();
  useSession.getState().set('signedOut');
}
