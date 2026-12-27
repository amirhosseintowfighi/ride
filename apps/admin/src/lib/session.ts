import 'server-only';
import type { Me, TokenPair } from '@ride/shared';
import { STAFF_ROLES } from '@ride/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_URL, IS_PROD } from './config';

/**
 * Admin session = API tokens kept in httpOnly cookies on the admin origin (BFF pattern, D-025).
 * Browser JS never sees a token; every API call is made by the Next.js server.
 */
const AT = 'ride_at';
const RT = 'ride_rt';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

/** Only in Server Functions / Route Handlers (Next forbids cookie writes during render). */
export async function setSession(t: TokenPair): Promise<void> {
  const jar = await cookies();
  const base = { httpOnly: true, secure: IS_PROD, sameSite: 'lax' as const, path: '/' };
  jar.set(AT, t.accessToken, { ...base, maxAge: t.accessExpiresInS });
  jar.set(RT, t.refreshToken, { ...base, maxAge: t.refreshExpiresInS });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(AT);
  jar.delete(RT);
}

export async function rawApi(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const multipart = init.body instanceof FormData; // fetch sets the boundary itself
  if (init.body && !multipart && !headers.has('content-type'))
    headers.set('content-type', 'application/json');
  if (init.token) headers.set('authorization', `Bearer ${init.token}`);
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(multipart ? 60_000 : 5000),
  });
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'unknown_error', body.message);
  return body as T;
}

/** Refresh tokens. Only callable where cookies may be written. Returns false if the session is gone. */
export async function refreshSession(): Promise<boolean> {
  const rt = (await cookies()).get(RT)?.value;
  if (!rt) return false;
  const res = await rawApi('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: rt }),
  });
  if (!res.ok) {
    await clearSession();
    return false;
  }
  await setSession((await res.json()) as TokenPair);
  return true;
}

/**
 * For Server Components (render): on 401 bounce through /session/refresh, which can set cookies.
 */
export async function apiForRender<T>(path: string, currentPath: string): Promise<T> {
  const at = (await cookies()).get(AT)?.value;
  if (!at) redirect(`/session/refresh?next=${encodeURIComponent(currentPath)}`);
  const res = await rawApi(path, { token: at });
  if (res.status === 401) redirect(`/session/refresh?next=${encodeURIComponent(currentPath)}`);
  return parse<T>(res);
}

/** For Server Functions (actions): refreshes inline once on 401. */
export async function apiForAction<T>(path: string, init: RequestInit = {}): Promise<T> {
  let at = (await cookies()).get(AT)?.value;
  if (!at && (await refreshSession())) at = (await cookies()).get(AT)?.value;
  if (!at) redirect('/login');
  let res = await rawApi(path, { ...init, token: at });
  if (res.status === 401 && (await refreshSession())) {
    res = await rawApi(path, { ...init, token: (await cookies()).get(AT)?.value });
  }
  if (res.status === 401) redirect('/login');
  return parse<T>(res);
}

export function isStaff(me: Pick<Me, 'role'>): boolean {
  return (STAFF_ROLES as readonly string[]).includes(me.role);
}

// mirrors the API's permission table (apps/api/src/auth/rbac.ts); the API enforces it regardless
export const canWriteCatalog = (me: Pick<Me, 'role'>) =>
  me.role === 'editor' || me.role === 'superadmin';
export const canWritePlaces = canWriteCatalog;
export const canWriteRoutes = canWriteCatalog;
export const canWriteAds = canWriteCatalog;
export const canModerate = (me: Pick<Me, 'role'>) =>
  me.role === 'moderator' || me.role === 'superadmin';
/** accounts and the audit log */
export const isSuperadmin = (me: Pick<Me, 'role'>) => me.role === 'superadmin';
