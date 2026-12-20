import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { refreshSession } from '@/lib/session';

/** Server Components cannot write cookies; they redirect here to rotate the session. */
export async function GET(req: NextRequest) {
  const next = req.nextUrl.searchParams.get('next') ?? '/';
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/';
  redirect((await refreshSession()) ? safeNext : '/login');
}
