import { ApiClient, ApiError } from '../src/api/client';
import { MemoryTokenStore } from '../src/auth/secureTokenStore';
import { ME } from '../test/helpers';

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

function setup() {
  const store = new MemoryTokenStore();
  const calls: string[] = [];
  let access = 'A0';
  let n = 0;
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    const path = url.replace('http://api', '');
    calls.push(path);
    if (path === '/auth/refresh') {
      await new Promise((r) => setTimeout(r, 5));
      const { refreshToken } = JSON.parse(String(init.body)) as { refreshToken: string };
      if (refreshToken !== `R${n}`) return json(401, { error: 'refresh_reused' });
      n += 1;
      access = `A${n}`;
      return json(200, {
        accessToken: access,
        refreshToken: `R${n}`,
        accessExpiresInS: 900,
        refreshExpiresInS: 2592000,
        user: ME,
      });
    }
    const auth = (init.headers as Record<string, string>).authorization;
    return auth === `Bearer ${access}` ? json(200, ME) : json(401, { error: 'unauthorized' });
  });
  const expired = jest.fn();
  const client = new ApiClient({
    baseUrl: 'http://api',
    store,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    onSessionExpired: expired,
  });
  return { store, calls, client, expired, rotateAccess: () => (access = 'stale-' + access) };
}

describe('ApiClient', () => {
  it('restores from the stored refresh token and shares ONE refresh across concurrent 401s', async () => {
    const t = setup();
    await t.store.setRefresh('R0');
    await Promise.all([t.client.request('/me'), t.client.request('/me'), t.client.request('/me')]);
    expect(t.calls.filter((c) => c === '/auth/refresh')).toHaveLength(1);
    expect(await t.store.getRefresh()).toBe('R1');
  });

  it('refreshes once on 401 and retries the request', async () => {
    const t = setup();
    await t.store.setRefresh('R0');
    await t.client.request('/me');
    t.rotateAccess(); // our in-memory access token is now rejected
    await expect(t.client.request('/me')).resolves.toMatchObject({ id: ME.id });
    expect(t.calls).toEqual(['/auth/refresh', '/me', '/me', '/auth/refresh', '/me']);
  });

  it('clears the session and reports expiry when refresh is rejected', async () => {
    const t = setup();
    await t.store.setRefresh('stolen');
    await expect(t.client.request('/me')).rejects.toBeInstanceOf(ApiError);
    expect(t.expired).toHaveBeenCalledTimes(1);
    expect(await t.store.getRefresh()).toBeNull();
  });

  it('maps fetch failures to a network error', async () => {
    const client = new ApiClient({
      baseUrl: 'http://api',
      store: new MemoryTokenStore(),
      fetchImpl: (async () => {
        throw new TypeError('Network request failed');
      }) as unknown as typeof fetch,
    });
    await expect(client.request('/motorcycle-models', {}, { auth: false })).rejects.toMatchObject({
      code: 'network',
      status: 0,
    });
  });
});

it('a file upload leaves the content type to fetch, which knows the boundary', async () => {
  const store = new MemoryTokenStore();
  const seen: RequestInit[] = [];
  const client = new ApiClient({
    baseUrl: 'http://api',
    store,
    fetchImpl: (async (_: string, init: RequestInit) => {
      seen.push(init);
      return json(200, {});
    }) as unknown as typeof fetch,
  });
  await client.request('/x', { method: 'PUT', body: new FormData() }, { auth: false });
  await client.request('/x', { method: 'PUT', body: '{}' }, { auth: false });
  expect(seen[0]!.headers).not.toHaveProperty('content-type');
  expect(seen[1]!.headers).toHaveProperty('content-type', 'application/json');
});
