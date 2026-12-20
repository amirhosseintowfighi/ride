'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { clearSession, rawApi } from '@/lib/session';

export async function logoutAction() {
  const rt = (await cookies()).get('ride_rt')?.value;
  if (rt)
    await rawApi('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: rt }),
    }).catch(() => {});
  await clearSession();
  redirect('/login');
}
