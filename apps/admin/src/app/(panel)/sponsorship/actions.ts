'use server';

import {
  campaignActionBodySchema,
  limitsSchema,
  packageBodySchema,
  refundBodySchema,
  toLatinDigits,
  type Limits,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { ApiError, apiForAction } from '@/lib/session';
import type { ActionState } from '../communityActions';
import { LIMITS_FA } from './limits';

const ERRORS_FA: Record<string, string> = {
  wrong_status: 'وضعیت این کمپین در این فاصله عوض شده. صفحه را تازه کن.',
  business_not_approved: 'کسب‌وکارش تأییدشده نیست.',
  not_your_place: 'این مکان دیگر به نام این کسب‌وکار نیست.',
  emergency_place: 'بیمارستان سپانسری نمی‌شود.',
  already_sponsored: 'این مکان در این روزها نشان دیگری دارد.',
  region_full: 'سقف کمپین‌های این منطقه پر است.',
  insufficient_role: 'دسترسی این کار را نداری.',
  paused_by_owner: 'صاحبش متوقفش کرده و فقط خودش ادامه می‌دهد.',
  nothing_to_refund: 'پول همین حالا دارد برمی‌گردد یا برگشته. صفحه را تازه کن.',
  not_found: 'پیدا نشد.',
};
async function send(method: string, path: string, body: unknown): Promise<ActionState> {
  try {
    await apiForAction(path, { method, body: JSON.stringify(body) });
  } catch (e) {
    if (e instanceof ApiError) return { error: ERRORS_FA[e.code] ?? 'انجام نشد. دوباره بزن.' };
    throw e;
  }
  revalidatePath('/campaigns');
  revalidatePath('/sponsorship');
  return {};
}

export async function campaignAction(
  id: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = campaignActionBodySchema.safeParse({
    action: form.get('decision'),
    reason: String(form.get('reason') ?? ''),
  });
  if (!body.success) return { error: 'دلیل را بنویس (دست‌کم ۳ حرف).' };
  return send('POST', `/admin/campaigns/${id}/action`, body.data);
}

export async function refundAction(
  id: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const body = refundBodySchema.safeParse({ reference: String(form.get('reason') ?? '') });
  if (!body.success) return { error: 'شماره‌ی پیگیری را بنویس (دست‌کم ۳ حرف).' };
  return send('POST', `/admin/campaigns/${id}/refund`, body.data);
}

export interface FormState extends ActionState {
  ok?: string;
  /** as typed: React empties the form after an action */
  values?: Record<string, string>;
}
const typed = (form: FormData, names: string[]) =>
  Object.fromEntries(names.map((n) => [n, String(form.get(n) ?? '').trim()]));
/** «۵۰۰٬۰۰۰» → 500000; NaN for anything that is not a whole number */
const whole = (s: string | undefined) => {
  const digits = toLatinDigits(s ?? '').replace(/[٬،,\s]/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
};

export async function savePackageAction(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const values = typed(form, ['name', 'days', 'priceToman', 'active', 'launch']);
  const body = packageBodySchema.safeParse({
    name: values.name,
    days: whole(values.days),
    priceToman: whole(values.priceToman),
    active: values.active === 'on',
    launch: values.launch === 'on',
  });
  if (!body.success)
    return {
      error: 'نام، تعداد روز (۱ تا ۳۶۵) و قیمت به تومان (دست‌کم ۱۰۰۰) را درست پر کن.',
      values,
    };
  const path = '/admin/sponsorship/packages';
  const r = await send(id ? 'PUT' : 'POST', id ? `${path}/${id}` : path, body.data);
  return r.error ? { ...r, values } : { ok: 'ذخیره شد.', ...(id && { values }) };
}

export async function saveLimitsAction(_: FormState, form: FormData): Promise<FormState> {
  const names = Object.keys(limitsSchema.shape);
  const values = typed(form, names);
  const body = limitsSchema.safeParse(
    Object.fromEntries(names.map((n) => [n, whole(values[n])] as const)),
  );
  if (!body.success)
    return {
      error: `«${LIMITS_FA[body.error.issues[0]!.path[0] as keyof Limits].label}» را درست پر کن.`,
      values,
    };
  const r = await send('PUT', '/admin/limits', body.data);
  return r.error ? { ...r, values } : { ok: 'ذخیره شد.', values };
}
