import type { Role } from '@ride/shared';

/**
 * Permission table (D-024). Routes ask for a permission, never for a role, so the policy lives
 * in one place and is unit-tested. superadmin implicitly has everything.
 */
export const PERMISSIONS = {
  'admin:access': ['moderator', 'editor'],
  'catalog:write': ['editor'],
  /** places, place categories, place photo uploads (M2a) */
  'places:write': ['editor'],
  /** curated routes and their photos (M6a) */
  'routes:write': ['editor'],
  /** ad slots, direct ads, sponsored places (M7) */
  'ads:write': ['editor'],
  /** business accounts and what they ask about places (W3) */
  'business:review': ['editor'],
  /** approve/reject user content: place photos, reviews, hazards */
  'content:moderate': ['moderator'],
  'users:manage': [],
  'audit:read': [],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  if (role === 'superadmin') return true;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
