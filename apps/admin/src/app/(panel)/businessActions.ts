'use server';

import { businessStatusBodySchema, decideClaimBodySchema } from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { ApiError, apiForAction } from '@/lib/session';
import type { ActionState } from './communityActions';

const ERRORS_FA: Record<string, string> = {
  wrong_status: 'وضعیت این کسب‌وکار در این فاصله عوض شده. صفحه را تازه کن.',
  business_not_approved: 'اول خود کسب‌وکار را تأیید کن.',
  claim_decided: 'این درخواست قبلاً بررسی شده. صفحه را تازه کن.',
  claim_changed: 'عکسی به این درخواست اضافه شده. صفحه را تازه کن و دوباره ببین.',
  place_taken:
    'این مکان به نام کسب‌وکار دیگری است. این درخواست را رد کن تا صاحبش بتواند اعتراض بفرستد.',
  no_evidence_photo: 'عکس مدرک هنوز نیامده.',
  not_your_place: 'این مکان دیگر به نام این کسب‌وکار نیست.',
  reply_changed: 'متن پاسخ عوض شده. صفحه را تازه کن.',
  insufficient_role: 'دسترسی این کار را نداری.',
  not_found: 'پیدا نشد. شاید پس گرفته شده.',
};
const NO_REASON = { error: 'دلیل را بنویس (دست‌کم ۳ حرف).' };

async function post(path: string, body: unknown, page: string): Promise<ActionState> {
  try {
    await apiForAction(path, { method: 'POST', body: JSON.stringify(body) });
  } catch (e) {
    if (e instanceof ApiError) return { error: ERRORS_FA[e.code] ?? 'انجام نشد. دوباره بزن.' };
    throw e;
  }
  revalidatePath(page);
  return {};
}

export async function businessStatusAction(
  id: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = businessStatusBodySchema.safeParse({
    status: form.get('decision'),
    reason: String(form.get('reason') ?? ''),
  });
  if (!body.success) return NO_REASON;
  return post(`/admin/businesses/${id}/status`, body.data, '/businesses');
}

export async function decideAction(
  what: { kind: 'claim' | 'reply'; id: string; version: string },
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = decideClaimBodySchema.safeParse({
    decision: form.get('decision'),
    version: what.version,
    reason: String(form.get('reason') ?? ''),
  });
  if (!body.success) return NO_REASON;
  return what.kind === 'claim'
    ? post(`/admin/place-claims/${what.id}/decision`, body.data, '/claims')
    : post(`/admin/review-replies/${what.id}/moderation`, body.data, '/moderation/replies');
}
