import { toLatinDigits } from '@ride/shared';
import { File, Paths } from 'expo-file-system';

/** The test build for phones (D-070). A function, so tests can switch it; Metro puts the value in. */
export const isPreview = () => process.env.EXPO_PUBLIC_PREVIEW === '1';

/** Android's emulator reaches its host at 10.0.2.2. */
export const DEFAULT_SERVER = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000';
const API_PORT = 4000;

/** Where the API is. Only a preview build can change it, and only there is a saved one used. */
export interface ServerSetting {
  url(): string;
  set(url: string): void;
}

const FILE = 'preview-server';
const disk = {
  read: () => {
    const f = new File(Paths.document, FILE);
    return f.exists ? f.textSync() : '';
  },
  write: (url: string) => new File(Paths.document, FILE).write(url),
};

export function createServerSetting(store: typeof disk = disk): ServerSetting {
  let url = (isPreview() && parseServer(store.read())) || DEFAULT_SERVER;
  return {
    url: () => url,
    set: (next) => {
      url = next;
      store.write(next);
    },
  };
}

/** «۱۹۲.۱۶۸.۱.۵» is enough: http and the port of the API are added. Null when it is no address. */
export function parseServer(typed: string): string | null {
  const text = toLatinDigits(typed).trim().toLowerCase();
  // by hand: the URL of React Native accepts almost anything
  const m = /^(?:(https?):\/\/)?([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?\/*$/.exec(text);
  if (!m) return null;
  const [, scheme = 'http', host, port] = m;
  return `${scheme}://${host}${port ? `:${port}` : scheme === 'http' ? `:${API_PORT}` : ''}`;
}

/** Does our API answer there? The admin and the web listen on the same computer. */
export async function checkServer(url: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetchImpl(`${url}/health`, { signal: ctrl.signal });
    const body = (await res.json()) as { status?: string; providers?: unknown };
    return res.ok && body.status === 'ok' && body.providers !== undefined;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
