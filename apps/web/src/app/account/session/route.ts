import { safeNext } from '@ride/bff';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { session } from '@/lib/session';

/** Pages cannot write cookies; they come here to renew the session. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get('next'), '/account');
  const signedIn = await session.refreshSession();
  redirect(
    signedIn || req.nextUrl.searchParams.has('optional')
      ? next
      : `/account/login?next=${encodeURIComponent(next)}`,
  );
}
