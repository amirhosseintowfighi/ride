'use server';

import { moderateHazardBodySchema, userStatusBodySchema } from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { ApiError, apiForAction } from '@/lib/session';

export interface ActionState {
  error?: string;
}

const ERRORS_FA: Record<string, string> = {
  hazard_changed: 'صدایی به این گزارش اضافه شده. صفحه را تازه کن و اول گوش بده.',
  superadmin_protected: 'حساب مدیر کل را نمی‌شود بست.',
  insufficient_role: 'دسترسی این کار را نداری.',
  not_found: 'پیدا نشد. شاید خود کاربر آن را پاک کرده.',
};

async function post(path: string, body: unknown): Promise<ActionState> {
  try {
    await apiForAction(path, { method: 'POST', body: JSON.stringify(body) });
    return {};
  } catch (e) {
    if (e instanceof ApiError) return { error: ERRORS_FA[e.code] ?? 'انجام نشد. دوباره بزن.' };
    throw e;
  }
}

export async function moderateHazardAction(
  { id, hasAudio }: { id: string; hasAudio: boolean },
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = moderateHazardBodySchema.parse({ decision: form.get('decision'), hasAudio });
  const r = await post(`/admin/hazards/${id}/moderation`, body);
  if (!r.error) revalidatePath('/moderation/hazards');
  return r;
}

export async function userStatusAction(
  id: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = userStatusBodySchema.safeParse({
    status: form.get('status'),
    reason: String(form.get('reason') ?? ''),
  });
  if (!body.success) return { error: 'دلیل را بنویس (دست‌کم ۳ حرف).' };
  const r = await post(`/admin/users/${id}/status`, body.data);
  if (!r.error) revalidatePath('/users');
  return r;
}
