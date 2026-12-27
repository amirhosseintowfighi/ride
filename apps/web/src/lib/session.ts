import 'server-only';
import { createSession } from '@ride/bff';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_URL, INDEXABLE } from './config';
import { forVisitor } from './visitor';

/** A rider's session: the same account and the same kind of tokens as in the app. */
export const session = createSession({
  apiUrl: API_URL,
  cookieNames: { access: 'web_at', refresh: 'web_rt' },
  secure: INDEXABLE, // on https
  cookies,
  redirect,
  refreshPath: '/account/session',
  loginPath: '/account/login',
  headers: async () => forVisitor(await headers()),
});
