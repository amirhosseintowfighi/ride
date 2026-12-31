import type { BusinessStatus, CampaignStatus } from '@ride/shared';
import type { Tone } from '@/components/ui';

export const CLAIM_STATUS_FA = {
  pending: 'در انتظار بررسی',
  approved: 'تأییدشده',
  rejected: 'ردشده',
} as const;
export const CLAIM_TONE = {
  pending: 'waiting',
  approved: 'good',
  rejected: 'bad',
} as const satisfies Record<keyof typeof CLAIM_STATUS_FA, Tone>;
export const BUSINESS_TONE: Record<BusinessStatus, Tone> = { ...CLAIM_TONE, suspended: 'paused' };
export const CAMPAIGN_TONE: Record<CampaignStatus, Tone> = {
  draft: 'draft',
  pending_review: 'waiting',
  active: 'good',
  paused: 'paused',
  ended: 'over',
  rejected: 'bad',
};
