import 'server-only';

/** Server-side API base URL. All API calls happen on the Next.js server (tokens never reach browser JS). */
export const API_URL =
  process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export const IS_PROD = process.env.NODE_ENV === 'production';
