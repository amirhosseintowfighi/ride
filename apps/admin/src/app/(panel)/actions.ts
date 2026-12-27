'use server';

import { redirect } from 'next/navigation';
import { session } from '@/lib/session';

export async function logoutAction() {
  await session.logout();
  redirect('/login');
}
