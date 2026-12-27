'use server';

import {
  campaignActionBodySchema,
  packageBodySchema,
  sponsorshipCapsSchema,
  toLatinDigits,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { ApiError, apiForAction } from '@/lib/session';
import type { ActionState } from '../communityActions';

const ERRORS_FA: Record<string, string> = {
  wrong_status: 'وضعیت این کمپین در این فاصله عوض شده. صفحه را تازه کن.',
  business_not_approved: 'کسب‌وکارش تأییدشده نیست.',
  not_your_place: 'این مکان دیگر به نام این کسب‌وکار نیست.',
  emergency_place: 'بیمارستان سپانسری نمی‌شود.',
  already_sponsored: 'این مکان در این روزها نشان دیگری دارد.',
  region_full: 'سقف کمپین‌های این منطقه پر است.',
  insufficient_role: 'دسترسی این کار را نداری.',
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
  const values = typed(form, ['name', 'days', 'priceToman', 'active']);
  const body = packageBodySchema.safeParse({
    name: values.name,
    days: whole(values.days),
    priceToman: whole(values.priceToman),
    active: values.active === 'on',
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

export async function saveCapsAction(_: FormState, form: FormData): Promise<FormState> {
  const values = typed(form, ['maxPerAnswer', 'maxPerRegion']);
  const body = sponsorshipCapsSchema.safeParse({
    maxPerAnswer: whole(values.maxPerAnswer),
    maxPerRegion: whole(values.maxPerRegion),
  });
  if (!body.success)
    return { error: 'دو عدد بنویس: نشان تا ۲۰ در هر فهرست، کمپین تا ۱۰۰۰ در هر منطقه.', values };
  const r = await send('PUT', '/admin/sponsorship/caps', body.data);
  return r.error ? { ...r, values } : { ok: 'ذخیره شد.', values };
}
