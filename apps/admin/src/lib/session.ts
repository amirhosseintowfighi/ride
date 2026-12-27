import 'server-only';
import { createSession } from '@ride/bff';
import { STAFF_ROLES, type Me } from '@ride/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_URL, IS_PROD } from './config';

export { ApiError } from '@ride/bff';

export const session = createSession({
  apiUrl: API_URL,
  cookieNames: { access: 'ride_at', refresh: 'ride_rt' },
  secure: IS_PROD,
  cookies,
  redirect,
  refreshPath: '/session/refresh',
  loginPath: '/login',
});
export const { rawApi, refreshSession, apiForRender, apiForAction } = session;

export function isStaff(me: Pick<Me, 'role'>): boolean {
  return (STAFF_ROLES as readonly string[]).includes(me.role);
}

// mirrors the API's permission table (apps/api/src/auth/rbac.ts); the API enforces it regardless
export const canWriteCatalog = (me: Pick<Me, 'role'>) =>
  me.role === 'editor' || me.role === 'superadmin';
export const canWritePlaces = canWriteCatalog;
export const canWriteRoutes = canWriteCatalog;
export const canWriteAds = canWriteCatalog;
/** business accounts and their claims on places */
export const canReviewBusiness = canWriteCatalog;
export const canModerate = (me: Pick<Me, 'role'>) =>
  me.role === 'moderator' || me.role === 'superadmin';
/** accounts and the audit log */
export const isSuperadmin = (me: Pick<Me, 'role'>) => me.role === 'superadmin';
