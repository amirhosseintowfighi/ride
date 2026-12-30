import type { z } from 'zod';
import { getJson } from './http';

/**
 * Written from their documents and tried against made-up answers only. While this is false,
 * production refuses it (config.ts). Before it becomes true: docs/manual-tests/M3b.md.
 */
export const NESHAN_TESTED: boolean = false;

/**
 * Neshan's web services, as documented on platform.neshan.org (checked 2026-12-23, D-046).
 * Error codes: 470 bad coordinates, 480 bad key, 481 quota used up, 482 too many per minute,
 * 483–485 the key isn't allowed to do this.
 */
export function neshanGet<T>(
  service: string,
  path: string,
  params: Record<string, string>,
  schema: z.ZodType<T>,
  apiKey: string,
  fetchFn: typeof fetch,
): Promise<T> {
  const url = new URL(path, 'https://api.neshan.org');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return getJson(`${service}:neshan`, url, schema, {
    fetch: fetchFn,
    headers: { 'Api-Key': apiKey },
    retryable: (s) => s === 481 || s === 482 || s === 429 || s >= 500,
  });
}
