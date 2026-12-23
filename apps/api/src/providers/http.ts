import type { z } from 'zod';
import { ProviderError } from './errors';

/** A status the caller may want to handle itself (e.g. fall back). */
export class ProviderHttpError extends ProviderError {
  constructor(
    provider: string,
    public readonly status: number,
    detail: string,
    retryable: boolean,
  ) {
    super(provider, `HTTP ${status}${detail ? `: ${detail}` : ''}`, retryable);
  }
}

/** GET a JSON answer and check its shape. Every failure is a ProviderError; no key ends up in it. */
export async function getJson<T>(
  provider: string,
  url: URL,
  schema: z.ZodType<T>,
  opts: {
    fetch: typeof fetch;
    headers?: Record<string, string>;
    timeoutMs?: number;
    retryable?: (status: number) => boolean;
  },
): Promise<T> {
  let res: Response;
  let body: unknown;
  try {
    res = await opts.fetch(url, {
      headers: opts.headers,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    body = await res.json().catch(() => null);
  } catch (cause) {
    throw new ProviderError(provider, 'no answer', true, { cause });
  }
  if (!res.ok) {
    const b = body as { reason?: unknown; message?: unknown } | null;
    const detail = String(b?.reason ?? b?.message ?? '').slice(0, 200);
    const retryable = opts.retryable ?? ((s: number) => s === 429 || s >= 500);
    throw new ProviderHttpError(provider, res.status, detail, retryable(res.status));
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ProviderError(provider, 'unexpected answer', false);
  return parsed.data;
}
