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
  /** called when the session is irrecoverably gone (refresh failed/reused) */
  onSessionExpired?: () => void;
  timeoutMs?: number;
}

/**
 * Small fetch wrapper:
 * - attaches the access token, refreshes once on 401 and retries the request;
 * - refresh is SINGLE-FLIGHT: concurrent 401s share one /auth/refresh call. This matters because
 *   the API treats a second use of the same refresh token as theft and revokes the session.
 */
export class ApiClient {
  private accessToken: string | null = null;
  private refreshing: Promise<boolean> | null = null;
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

  private async raw(path: string, init: RequestInit, token: string | null): Promise<Response> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (init.body) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.o.timeoutMs ?? 10_000);
    try {
      return await this.fetchImpl(`${this.o.baseUrl}${path}`, {
        ...init,
        headers,
        signal: ctrl.signal,
      });
    } catch {
      throw new ApiError(0, 'network');
    } finally {
      clearTimeout(timer);
    }
  }

  /** Try to restore/rotate the session from the stored refresh token. */
  refresh(): Promise<boolean> {
    this.refreshing ??= (async () => {
      try {
        const rt = await this.o.store.getRefresh();
        if (!rt) return false;
        const res = await this.raw(
          '/auth/refresh',
          { method: 'POST', body: JSON.stringify({ refreshToken: rt }) },
          null,
        );
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            await this.clearSession();
            this.o.onSessionExpired?.();
          }
          return false;
        }
        await this.setSession(tokenPairSchema.parse(await res.json()));
        return true;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async request<T>(
    path: string,
    init: RequestInit = {},
    opts: { auth?: boolean } = {},
  ): Promise<T> {
    const auth = opts.auth ?? true;
    if (auth && !this.accessToken) await this.refresh();
    let res = await this.raw(path, init, auth ? this.accessToken : null);
    if (auth && res.status === 401 && (await this.refresh())) {
      res = await this.raw(path, init, this.accessToken);
    }
    if (res.status === 204) return undefined as T;
    const body = (await res.json().catch(() => ({}))) as { error?: string; retryAfterS?: number };
    if (!res.ok) throw new ApiError(res.status, body.error ?? 'unknown_error', body.retryAfterS);
    return body as T;
  }
}
