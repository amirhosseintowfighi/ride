import type { Me } from '@ride/shared';
import type { Route } from '../nav/store';

/** Where to go after sign-in / app start: finish onboarding first, then home. */
export function nextAfterSignIn(me: Me): Route {
  if (me.weightKg === null || me.emergencyContacts.length === 0)
    return { name: 'profile', onboarding: true };
  return { name: 'home' };
}
