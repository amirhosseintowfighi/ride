/**
 * Sessions of our Next.js apps (BFF, D-025): the API's tokens live in httpOnly cookies on the app's
 * own origin, and only its server calls the API. Next itself is handed in, so that this package
 * can't bring a second copy of it.
 */
import { errorCodeFa, iranMobileSchema, otpCodeSchema, type TokenPair } from '@ride/shared';

interface Jar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: object): unknown;
  delete(name: string): unknown;
}
export interface SessionOptions {
  apiUrl: string;
  /** cookies don't know ports: two apps on localhost need different names */
  cookieNames: { access: string; refresh: string };
  secure: boolean;
  cookies: () => Promise<Jar>;
  redirect: (url: string) => never;
  /** a route handler that calls `refreshSession`, for pages, which can't write cookies */
  refreshPath: string;
  loginPath: string;
  headers?: () => Promise<Record<string, string>>;
}
type Init = RequestInit & { token?: string; timeoutMs?: number };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

/** a path of this app, never another site */
export const safeNext = (next: unknown, otherwise: string): string =>
  typeof next === 'string' && /^\/(?![/\\])[^\\\s]*$/.test(next) ? next : otherwise;

export async function parseAnswer<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'unknown_error', body.message);
  return body as T;
}

export function createSession(o: SessionOptions) {
  const { access, refresh } = o.cookieNames;
  const accessToken = async () => (await o.cookies()).get(access)?.value;

  /** Only in Server Functions / Route Handlers (Next forbids cookie writes during render). */
  async function setSession(t: TokenPair): Promise<void> {
    const jar = await o.cookies();
    const base = { httpOnly: true, secure: o.secure, sameSite: 'lax' as const, path: '/' };
    jar.set(access, t.accessToken, { ...base, maxAge: t.accessExpiresInS });
    jar.set(refresh, t.refreshToken, { ...base, maxAge: t.refreshExpiresInS });
  }

  async function clearSession(): Promise<void> {
    const jar = await o.cookies();
    jar.delete(access);
    jar.delete(refresh);
  }

  async function rawApi(path: string, { token, timeoutMs, ...init }: Init = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    for (const [k, v] of Object.entries((await o.headers?.()) ?? {})) headers.set(k, v);
    const multipart = init.body instanceof FormData; // fetch sets the boundary itself
    if (init.body && !multipart && !headers.has('content-type'))
      headers.set('content-type', 'application/json');
    if (token) headers.set('authorization', `Bearer ${token}`);
    return fetch(`${o.apiUrl}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs ?? (multipart ? 60_000 : 5000)),
    });
  }

  /** Refresh tokens, where cookies may be written. Returns false if the session is gone. */
  async function refreshSession(): Promise<boolean> {
    const refreshToken = (await o.cookies()).get(refresh)?.value;
    if (!refreshToken) return false;
    const res = await rawApi('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
    if (res.status === 401 || res.status === 403) {
      await clearSession();
      return false;
    }
    if (!res.ok) throw new ApiError(res.status, 'refresh_failed'); // not the session's fault
    await setSession((await res.json()) as TokenPair);
    return true;
  }

  const viaRefresh = (currentPath: string, optional = false) =>
    o.redirect(
      `${o.refreshPath}?next=${encodeURIComponent(currentPath)}${optional ? '&optional=1' : ''}`,
    );

  /** For Server Components (render): on 401 bounce through `refreshPath`, which can set cookies. */
  async function apiForRender<T>(path: string, currentPath: string): Promise<T> {
    const token = await accessToken();
    if (!token) return viaRefresh(currentPath);
    const res = await rawApi(path, { token });
    if (res.status === 401) return viaRefresh(currentPath);
    return parseAnswer<T>(res);
  }

  /** For pages that are open to everybody: null = nobody is signed in. */
  async function apiIfSignedIn<T>(path: string, currentPath: string): Promise<T | null> {
    const token = await accessToken();
    if (!token) {
      if ((await o.cookies()).get(refresh)) return viaRefresh(currentPath, true);
      return null;
    }
    const res = await rawApi(path, { token });
    return res.status === 401 ? null : parseAnswer<T>(res);
  }

  /** As the signed-in user if there is one (refreshed once if needed), as a visitor otherwise. */
  async function callAsAnybody(path: string, init: Init = {}): Promise<Response> {
    let token = await accessToken();
    if (!token && (await refreshSession())) token = await accessToken();
    const res = await rawApi(path, { ...init, token });
    if (res.status !== 401 || !token) return res;
    return rawApi(path, {
      ...init,
      token: (await refreshSession()) ? await accessToken() : undefined,
    });
  }

  /** For Server Functions (actions): signed in, or off to the login page. */
  async function apiForAction<T>(
    path: string,
    init: Init = {},
    loginPath = o.loginPath,
  ): Promise<T> {
    const jar = await o.cookies();
    if (!jar.get(access) && !jar.get(refresh)) return o.redirect(loginPath);
    const res = await callAsAnybody(path, init);
    if (res.status === 401) return o.redirect(loginPath);
    return parseAnswer<T>(res);
  }

  async function logout(): Promise<void> {
    const refreshToken = (await o.cookies()).get(refresh)?.value;
    if (refreshToken)
      await rawApi('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    await clearSession();
  }

  return {
    setSession,
    clearSession,
    rawApi,
    refreshSession,
    apiForRender,
    apiIfSignedIn,
    callAsAnybody,
    apiForAction,
    logout,
  };
}
export type Session = ReturnType<typeof createSession>;

// ───────── sign-in by SMS code ─────────

export type LoginState =
  { step: 'phone'; error?: string } | { step: 'code'; phone: string; error?: string };

/** this server could not reach the API: that is not the visitor's internet */
const messageOf = (e: unknown) =>
  e instanceof ApiError ? errorCodeFa(e.code) : 'سرور در دسترس نیست. کمی بعد دوباره امتحان کن.';

/** One step of the login form. 'done' = the session is set.  */
export async function loginStep(
  s: Session,
  prev: LoginState,
  form: FormData,
  /** a message for somebody who may not in */
  refuse: (user: TokenPair['user']) => string | null = () => null,
): Promise<LoginState | 'done'> {
  if (form.get('intent') === 'restart') return { step: 'phone' };
  const post = async <T>(path: string, body: object) =>
    parseAnswer<T>(await s.rawApi(path, { method: 'POST', body: JSON.stringify(body) }));

  if (prev.step === 'phone' || form.get('intent') === 'resend') {
    const phone = iranMobileSchema.safeParse(
      prev.step === 'code' ? prev.phone : String(form.get('phone') ?? ''),
    );
    if (!phone.success) return { step: 'phone', error: 'شماره موبایل معتبر نیست.' };
    try {
      await post('/auth/otp/request', { phone: phone.data });
      return { step: 'code', phone: phone.data };
    } catch (e) {
      return { ...prev, error: messageOf(e) };
    }
  }

  const code = otpCodeSchema.safeParse(String(form.get('code') ?? ''));
  if (!code.success) return { ...prev, error: 'کد ۶ رقمی را وارد کن.' };
  try {
    const tokens = await post<TokenPair>('/auth/otp/verify', {
      phone: prev.phone,
      code: code.data,
    });
    const no = refuse(tokens.user);
    if (no) {
      // no session is left behind for somebody who may not in
      await post('/auth/logout', { refreshToken: tokens.refreshToken });
      return { step: 'phone', error: no };
    }
    await s.setSession(tokens);
    return 'done';
  } catch (e) {
    return { ...prev, error: messageOf(e) };
  }
}
