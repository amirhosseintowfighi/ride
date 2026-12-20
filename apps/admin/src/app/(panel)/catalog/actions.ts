'use server';

import {
  createMotorcycleModelBodySchema,
  toLatinDigits,
  updateMotorcycleModelBodySchema,
  type MotorcycleModel,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, apiForAction } from '@/lib/session';
import { NUMBER_FIELDS } from './fields';

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

const num = (v: FormDataEntryValue | null) => {
  const s = toLatinDigits(String(v ?? ''))
    .replace('٫', '.')
    .trim();
  return s === '' ? null : Number(s);
};
const text = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').trim();
  return s === '' ? null : s;
};

function readForm(form: FormData) {
  const out: Record<string, unknown> = {
    make: text(form.get('make')),
    model: text(form.get('model')),
    category: text(form.get('category')),
    paramSource: text(form.get('paramSource')),
    massIncludesFuel: form.get('massIncludesFuel') === 'on',
    specSource: text(form.get('specSource')),
    notes: text(form.get('notes')),
  };
  for (const f of NUMBER_FIELDS) out[f.name] = num(form.get(f.name));
  return out;
}

function toState(e: unknown): FormState {
  if (e instanceof ApiError) {
    if (e.code === 'insufficient_role')
      return { error: 'نقش شما اجازه‌ی ویرایش کاتالوگ را ندارد.' };
    if (e.code === 'model_in_use')
      return { error: 'این مدل در گاراژ موتورسوارها استفاده شده و حذف‌شدنی نیست.' };
    if (e.code === 'already_exists') return { error: 'مدلی با همین سازنده، نام و سال وجود دارد.' };
    return { error: e.message };
  }
  throw e;
}

function zodErrors(issues: { path: PropertyKey[]; message: string }[]): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? '_')] ??= 'مقدار نامعتبر';
  return { error: 'چند فیلد نامعتبر است.', fieldErrors };
}

export async function createModelAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = createMotorcycleModelBodySchema.safeParse(readForm(form));
  if (!parsed.success) return zodErrors(parsed.error.issues);
  try {
    await apiForAction<MotorcycleModel>('/admin/motorcycle-models', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return toState(e);
  }
  revalidatePath('/catalog');
  redirect('/catalog');
}

export async function updateModelAction(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = updateMotorcycleModelBodySchema.safeParse(readForm(form));
  if (!parsed.success) return zodErrors(parsed.error.issues);
  try {
    await apiForAction<MotorcycleModel>(`/admin/motorcycle-models/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return toState(e);
  }
  revalidatePath('/catalog');
  redirect('/catalog');
}

export async function deleteModelAction(id: string, _: FormState): Promise<FormState> {
  try {
    await apiForAction(`/admin/motorcycle-models/${id}`, { method: 'DELETE' });
  } catch (e) {
    return toState(e);
  }
  revalidatePath('/catalog');
  redirect('/catalog');
}
