'use server';

import { loginStep, type LoginState } from '@ride/bff';
import { redirect } from 'next/navigation';
import { isStaff, session } from '@/lib/session';

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const next = await loginStep(session, prev, form, (user) =>
    isStaff(user) ? null : 'این شماره دسترسی به پنل مدیریت ندارد.',
  );
  return next === 'done' ? redirect('/') : next;
}
