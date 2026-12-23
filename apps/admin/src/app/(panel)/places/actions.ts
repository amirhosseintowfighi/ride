'use server';

import {
  createPlaceBodySchema,
  moderatePhotoBodySchema,
  placeCategorySchema,
  toLatinDigits,
  updatePlaceBodySchema,
  updatePlaceCategoryBodySchema,
  type AdminPlace,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, apiForAction } from '@/lib/session';
import { placeErrorFa } from './fields';

export interface FormState {
  error?: string;
  ok?: string;
  fieldErrors?: Record<string, string>;
  /** what was submitted: React resets uncontrolled fields after an action, the form refills from this */
  values?: ReturnType<typeof readPlace>;
}

const text = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').trim();
  return s === '' ? null : s;
};
const num = (v: FormDataEntryValue | null) => {
  const s = toLatinDigits(String(v ?? ''))
    .replace('٫', '.')
    .trim();
  return s === '' ? null : Number(s);
};

function readPlace(form: FormData) {
  return {
    categoryKey: text(form.get('categoryKey')),
    name: text(form.get('name')),
    nameEn: text(form.get('nameEn')),
    lat: num(form.get('lat')),
    lon: num(form.get('lon')),
    address: text(form.get('address')),
    phone: text(form.get('phone')),
    openingHours: text(form.get('openingHours')),
    priceRange: num(form.get('priceRange')),
    premium: form.get('premium') === 'on',
    verified: form.get('verified') === 'on',
    testedNote: text(form.get('testedNote')),
    fuelTypes: form.getAll('fuelTypes').map(String),
  };
}

function fail(e: unknown): FormState {
  if (e instanceof ApiError) return { error: placeErrorFa(e.code) };
  throw e;
}

function zodErrors(issues: { path: PropertyKey[]; message: string }[]): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? '_');
    fieldErrors[k] ??=
      i.message === 'premium_requires_tested_note'
        ? placeErrorFa('premium_requires_tested_note')
        : 'مقدار نامعتبر';
  }
  return { error: 'چند فیلد نامعتبر است.', fieldErrors };
}

export async function createPlaceAction(_: FormState, form: FormData): Promise<FormState> {
  const values = readPlace(form);
  const parsed = createPlaceBodySchema.safeParse(values);
  if (!parsed.success) return { ...zodErrors(parsed.error.issues), values };
  let created: AdminPlace;
  try {
    created = await apiForAction<AdminPlace>('/admin/places', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return { ...fail(e), values };
  }
  revalidatePath('/places');
  redirect(`/places/${created.id}?created=1`);
}

export async function updatePlaceAction(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const values = readPlace(form);
  const parsed = updatePlaceBodySchema.safeParse(values);
  if (!parsed.success) return { ...zodErrors(parsed.error.issues), values };
  // same rule as on create, checked here for a clear field error (the API re-checks the merged row)
  if (parsed.data.premium && !parsed.data.testedNote)
    return {
      ...zodErrors([{ path: ['testedNote'], message: 'premium_requires_tested_note' }]),
      values,
    };
  try {
    await apiForAction<AdminPlace>(`/admin/places/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return { ...fail(e), values };
  }
  revalidatePath('/places');
  revalidatePath(`/places/${id}`);
  return { ok: 'ذخیره شد.', values };
}

export async function deletePlaceAction(id: string, _: FormState): Promise<FormState> {
  try {
    await apiForAction(`/admin/places/${id}`, { method: 'DELETE' });
  } catch (e) {
    return fail(e);
  }
  revalidatePath('/places');
  redirect('/places');
}

export async function uploadPhotoAction(
  placeId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: placeErrorFa('file_required') };
  const body = new FormData();
  const caption = text(form.get('caption'));
  if (caption) body.set('caption', caption);
  body.set('file', file, file.name); // file last: the API reads fields before the file stream
  try {
    await apiForAction(`/admin/places/${placeId}/photos`, { method: 'POST', body });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/places/${placeId}`);
  return { ok: 'عکس بارگذاری شد و در صف بررسی است.' };
}

export async function deletePhotoAction(
  placeId: string,
  photoId: string,
  _: FormState,
): Promise<FormState> {
  try {
    await apiForAction(`/admin/photos/${photoId}`, { method: 'DELETE' });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/places/${placeId}`);
  revalidatePath('/moderation');
  return {};
}

export async function moderatePhotoAction(
  photoId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const decision = String(form.get('decision'));
  const parsed = moderatePhotoBodySchema.safeParse(
    decision === 'rejected' ? { decision, reason: text(form.get('reason')) ?? '' } : { decision },
  );
  if (!parsed.success) return { error: 'برای رد کردن، دلیل را بنویس (دست‌کم ۳ حرف).' };
  try {
    await apiForAction(`/admin/photos/${photoId}/moderation`, {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath('/moderation');
  return {};
}

export async function createCategoryAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = placeCategorySchema.safeParse({
    key: text(form.get('key')),
    nameFa: text(form.get('nameFa')),
    icon: text(form.get('icon')),
    order: num(form.get('order')) ?? 100,
  });
  if (!parsed.success) return zodErrors(parsed.error.issues);
  try {
    await apiForAction('/admin/place-categories', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath('/places/categories');
  return { ok: 'دسته اضافه شد.' };
}

export async function updateCategoryAction(
  key: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = updatePlaceCategoryBodySchema.safeParse({
    nameFa: text(form.get('nameFa')) ?? undefined,
    order: num(form.get('order')) ?? undefined,
  });
  if (!parsed.success) return zodErrors(parsed.error.issues);
  try {
    await apiForAction(`/admin/place-categories/${key}`, {
      method: 'PATCH',
      body: JSON.stringify(parsed.data),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath('/places/categories');
  return { ok: 'ذخیره شد.' };
}

export async function deleteCategoryAction(key: string, _: FormState): Promise<FormState> {
  try {
    await apiForAction(`/admin/place-categories/${key}`, { method: 'DELETE' });
  } catch (e) {
    return fail(e);
  }
  revalidatePath('/places/categories');
  return {};
}
