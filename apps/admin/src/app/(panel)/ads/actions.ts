'use server';

import {
  adBodySchema,
  adPlacementBodySchema,
  parseJalaliDay,
  sponsorshipBodySchema,
  type AdSlot,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { ApiError, apiForAction } from '@/lib/session';

export interface AdFormState {
  error?: string;
  ok?: string;
  fieldErrors?: Record<string, string>;
  /** as typed: React empties the form after an action */
  values?: Record<string, string>;
  slots?: string[];
}

const FIELD_FA: Record<string, string> = {
  url: 'پیوند باید با https شروع شود.',
  slots: 'دست‌کم یک جا را انتخاب کن.',
  startsOn: 'تاریخ شمسی بنویس، مثل ۱۴۰۵/۱۰/۰۵.',
  endsOn: 'تاریخ شمسی بنویس، مثل ۱۴۰۵/۱۰/۰۵.',
};
const ERRORS_FA: Record<string, string> = {
  insufficient_role: 'دسترسی این کار را نداری.',
  emergency_place: 'بیمارستان سپانسری نمی‌شود.',
  already_sponsored: 'این مکان در این روزها کمپین خریده‌شده دارد.',
  region_full: 'سقف کمپین‌های این منطقه پر است.',
  not_found: 'پیدا نشد. شاید کسی آن را حذف کرده.',
};

async function send(method: string, path: string, body?: unknown): Promise<AdFormState> {
  try {
    await apiForAction(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) });
  } catch (e) {
    if (e instanceof ApiError) return { error: ERRORS_FA[e.code] ?? 'انجام نشد. دوباره بزن.' };
    throw e;
  }
  revalidatePath('/ads');
  revalidatePath('/places/[id]', 'page');
  return {};
}

const typed = (form: FormData, names: string[]) =>
  Object.fromEntries(names.map((n) => [n, String(form.get(n) ?? '').trim()]));

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const { path, message } of issues) {
    const k = String(path[0]);
    out[k] ??=
      message === 'ends_before_start'
        ? 'روز پایان پیش از روز شروع است.'
        : (FIELD_FA[k] ?? 'خالی یا خیلی بلند است.');
  }
  return out;
}

export async function saveAdAction(
  id: string | null,
  _: AdFormState,
  form: FormData,
): Promise<AdFormState> {
  const values = typed(form, ['advertiser', 'title', 'body', 'url', 'startsOn', 'endsOn']);
  const slots = form.getAll('slots').map(String);
  const parsed = adBodySchema.safeParse({
    ...values,
    slots,
    body: values.body || null,
    startsOn: parseJalaliDay(values.startsOn!),
    endsOn: parseJalaliDay(values.endsOn!),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values, slots };
  const r = await send(id ? 'PUT' : 'POST', id ? `/admin/ads/${id}` : '/admin/ads', parsed.data);
  return r.error ? { ...r, values, slots } : { ok: 'ذخیره شد.' };
}

export const deleteAdAction = async (id: string, _: AdFormState) =>
  send('DELETE', `/admin/ads/${id}`);

export const slotAction = async (slot: AdSlot, enabled: boolean, _: AdFormState) =>
  send('PUT', `/admin/ad-slots/${slot}`, adPlacementBodySchema.parse({ enabled }));

export async function sponsorAction(
  placeId: string,
  _: AdFormState,
  form: FormData,
): Promise<AdFormState> {
  const values = typed(form, ['label', 'startsOn', 'endsOn']);
  const parsed = sponsorshipBodySchema.safeParse({
    label: values.label,
    startsOn: parseJalaliDay(values.startsOn!),
    endsOn: parseJalaliDay(values.endsOn!),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values };
  const r = await send('PUT', `/admin/places/${placeId}/sponsorship`, parsed.data);
  return r.error ? { ...r, values } : { ok: 'ذخیره شد.' };
}

export const unsponsorAction = async (placeId: string, _: AdFormState) =>
  send('DELETE', `/admin/places/${placeId}/sponsorship`);
