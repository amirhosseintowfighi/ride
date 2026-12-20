import type { MessageKey } from './fa';

/** English scaffold only (PLAN: languages beyond fa/en out of scope). Missing keys fall back to fa. */
export const en: Partial<Record<MessageKey, string>> = {
  'app.name': 'Rekab',
  'app.tagline': 'Navigation for adventure riders',
  'common.ok': 'OK',
  'common.cancel': 'Cancel',
  'common.sampleBadge': 'Sample',
  'nav.offlineRerouteUnavailable': 'New route unavailable offline. Return to route.',
};
