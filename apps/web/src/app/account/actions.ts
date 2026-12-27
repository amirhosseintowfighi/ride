'use server';

import { ApiError } from '@ride/bff';
import { errorCodeFa, type SavedTrip } from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { session } from '@/lib/session';

/** null = it went well */
export type Outcome = { error: string } | null;
const failed = (e: unknown): Outcome => {
  if (e instanceof ApiError) return { error: errorCodeFa(e.code) };
  throw e; // Next's own redirects come through here too
};

export async function logoutAction() {
  await session.logout();
  redirect('/');
}

export async function saveTripAction(
  planId: string,
  next: string,
  _: Outcome,
  form: FormData,
): Promise<Outcome> {
  const title = String(form.get('title') ?? '').trim();
  if (!title) return { error: 'برای سفر یک اسم بنویس.' };
  let trip: SavedTrip;
  try {
    // the plan's own id: saving twice can't make a second trip
    trip = await session.apiForAction<SavedTrip>(
      `/trips/${encodeURIComponent(planId)}`,
      { method: 'PUT', body: JSON.stringify({ planId, title }) },
      `/account/login?next=${encodeURIComponent(next)}`,
    );
  } catch (e) {
    return failed(e);
  }
  redirect(`/account/trips/${trip.id}`);
}

export async function shareTripAction(id: string, share: boolean): Promise<Outcome> {
  const path = `/trips/${encodeURIComponent(id)}/share`;
  try {
    await session.apiForAction(path, { method: share ? 'POST' : 'DELETE' });
  } catch (e) {
    return failed(e);
  }
  revalidatePath(`/account/trips/${id}`);
  return null;
}

export async function deleteTripAction(id: string): Promise<Outcome> {
  try {
    await session.apiForAction(`/trips/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (e) {
    return failed(e);
  }
  redirect('/account');
}
