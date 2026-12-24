import { tokenPairSchema, type TokenPair } from '@ride/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly retryAfterS?: number,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

/** Persisted refresh token (SecureStore on device, memory in tests). Access token stays in memory. */
export interface TokenStore {
  getRefresh(): Promise<string | null>;
  setRefresh(token: string): Promise<void>;
  clear(): Promise<void>;
}

export interface ApiClientOptions {
  baseUrl: string;
  store: TokenStore;
  fetchImpl?: typeof fetch;
  /** called when the server rejects the refresh token (expired, revoked or reused) */
  onSessionExpired?: () => void;
  /** reachability signal: false on a network failure / 5xx, true on any answer from the API */
  onReachability?: (reachable: boolean) => void;
  timeoutMs?: number;
}

/**
 * - `ok`: new token pair stored
 * - `none`: no refresh token stored (signed out)
 * - `rejected`: the API refused the token → the session is gone
 * - `unreachable`: network failure or server error → the session is still presumed valid
 */
export type RefreshResult = 'ok' | 'none' | 'rejected' | 'unreachable';

/**
 * Small fetch wrapper:
 * - attaches the access token, refreshes once on 401 and retries the request;
 * - refresh is SINGLE-FLIGHT: concurrent 401s share one /auth/refresh call. This matters because
 *   the API treats a second use of the same refresh token as theft and revokes the session.
 */
export class ApiClient {
  private accessToken: string | null = null;
  private refreshing: Promise<RefreshResult> | null = null;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly o: ApiClientOptions) {
    this.fetchImpl = o.fetchImpl ?? fetch;
  }

  async setSession(t: TokenPair): Promise<void> {
    this.accessToken = t.accessToken;
    await this.o.store.setRefresh(t.refreshToken);
  }

  async clearSession(): Promise<void> {
    this.accessToken = null;
    await this.o.store.clear();
  }

  hasAccessToken(): boolean {
    return this.accessToken !== null;
  }

  private async raw(
    path: string,
    init: RequestInit,
    token: string | null,
    timeoutMs = this.o.timeoutMs ?? 10_000,
  ): Promise<Response> {
    const headers: Record<string, string> = { accept: 'application/json' };
    // a form gets its content type from fetch, with the boundary in it
    if (init.body && !(init.body instanceof FormData)) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.o.baseUrl}${path}`, {
        ...init,
        headers,
        signal: ctrl.signal,
      });
    } catch {
      this.o.onReachability?.(false);
      throw new ApiError(0, 'network');
    } finally {
      clearTimeout(timer);
    }
    this.o.onReachability?.(res.status < 500);
    return res;
  }

  /** Try to restore/rotate the session from the stored refresh token. Never throws. */
  refresh(): Promise<RefreshResult> {
    this.refreshing ??= (async (): Promise<RefreshResult> => {
      try {
        const rt = await this.o.store.getRefresh();
        if (!rt) return 'none';
        let res: Response;
        try {
          res = await this.raw(
            '/auth/refresh',
            { method: 'POST', body: JSON.stringify({ refreshToken: rt }) },
            null,
          );
        } catch {
          return 'unreachable';
        }
        if (res.status === 401 || res.status === 403) {
          await this.clearSession();
          this.o.onSessionExpired?.();
          return 'rejected';
        }
        if (!res.ok) return 'unreachable';
        await this.setSession(tokenPairSchema.parse(await res.json()));
        return 'ok';
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async request<T>(
    path: string,
    init: RequestInit = {},
    opts: { auth?: boolean; timeoutMs?: number } = {},
  ): Promise<T> {
    const auth = opts.auth ?? true;
    if (auth && !this.accessToken) await this.refresh();
    let res = await this.raw(path, init, auth ? this.accessToken : null, opts.timeoutMs);
    if (auth && res.status === 401 && (await this.refresh()) === 'ok') {
      res = await this.raw(path, init, this.accessToken, opts.timeoutMs);
    }
    if (res.status === 204) return undefined as T;
    const body = (await res.json().catch(() => ({}))) as { error?: string; retryAfterS?: number };
    if (!res.ok) throw new ApiError(res.status, body.error ?? 'unknown_error', body.retryAfterS);
    return body as T;
  }
}
