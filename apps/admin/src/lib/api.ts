export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface HealthResponse {
  status: 'ok';
  providers: Record<string, string>;
  flags: { hazardCheckpoint: boolean };
}

export interface ReadyResponse {
  status: 'ready' | 'degraded';
  checks: Record<string, { ok: boolean; detail?: string }>;
}

/** Fetch JSON with a short timeout. Returns null when the API is unreachable (honest empty state). */
export async function getJson<T>(path: string, timeoutMs = 2000): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // /health/ready answers 503 with a valid body when degraded
    if (!res.ok && res.status !== 503) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
