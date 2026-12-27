'use server';

import { loginStep, safeNext, type LoginState } from '@ride/bff';
import { redirect } from 'next/navigation';
import { session } from '@/lib/session';

export async function loginAction(
  next: string,
  prev: LoginState,
  form: FormData,
): Promise<LoginState> {
  const state = await loginStep(session, prev, form);
  return state === 'done' ? redirect(safeNext(next, '/account')) : state;
}
