'use server';

import {
  createRouteBodySchema,
  moderateReviewBodySchema,
  routeLineSchema,
  routeStatusSchema,
  updateRouteBodySchema,
  type AdminRoute,
  type ReviewKind,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, apiForAction } from '@/lib/session';
import { routeErrorFa } from './fields';

export interface RouteFormState {
  error?: string;
  ok?: string;
  values?: Record<string, unknown>;
}

const text = (v: FormDataEntryValue | null) => String(v ?? '').trim() || null;

async function send(path: string, init: RequestInit): Promise<RouteFormState> {
  try {
    await apiForAction(path, init);
    return {};
  } catch (e) {
    if (e instanceof ApiError) return { error: routeErrorFa(e.code) };
    throw e;
  }
}
const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

export async function createRouteAction(
  _: RouteFormState,
  form: FormData,
): Promise<RouteFormState> {
  const values = { title: text(form.get('title')) ?? '', slug: text(form.get('slug')) ?? '' };
  const parsed = createRouteBodySchema.safeParse(values);
  if (!parsed.success)
    return {
      error: 'عنوان دست‌کم ۳ حرف باشد. نشانی انگلیسی فقط حرف کوچک، رقم و خط تیره دارد.',
      values,
    };
  let created: AdminRoute;
  try {
    created = await apiForAction<AdminRoute>('/admin/routes', json('POST', parsed.data));
  } catch (e) {
    if (e instanceof ApiError) return { error: routeErrorFa(e.code), values };
    throw e;
  }
  revalidatePath('/routes');
  redirect(`/routes/${created.id}`);
}

export async function updateRouteAction(
  id: string,
  _: RouteFormState,
  form: FormData,
): Promise<RouteFormState> {
  const values = {
    title: text(form.get('title')) ?? '',
    summary: text(form.get('summary')),
    tags: form.getAll('tags').map(String),
    seasons: form.getAll('seasons').map(String),
    premium: form.get('premium') === 'on',
    difficultyOverride: form.get('difficultyOverride')
      ? Number(form.get('difficultyOverride'))
      : null,
  };
  const parsed = updateRouteBodySchema.safeParse(values);
  if (!parsed.success) return { error: 'عنوان یا توضیح نامعتبر است.', values };
  const r = await send(`/admin/routes/${id}`, json('PATCH', parsed.data));
  if (r.error) return { ...r, values };
  revalidatePath(`/routes/${id}`);
  return { ok: 'ذخیره شد.', values };
}

export async function saveLineAction(
  id: string,
  line: [number, number][],
): Promise<RouteFormState> {
  if (!routeLineSchema.safeParse(line).success) return { error: 'خط مسیر باید داخل ایران باشد.' };
  const r = await send(`/admin/routes/${id}`, json('PATCH', { line }));
  if (r.error) return r;
  revalidatePath(`/routes/${id}`);
  return { ok: 'خط مسیر ذخیره شد.' };
}

export async function setStatusAction(
  id: string,
  _: RouteFormState,
  form: FormData,
): Promise<RouteFormState> {
  const status = routeStatusSchema.parse(form.get('status'));
  const r = await send(`/admin/routes/${id}/status`, json('POST', { status }));
  if (r.error) return r;
  revalidatePath('/routes');
  revalidatePath(`/routes/${id}`);
  return {};
}

export async function uploadRoutePhotoAction(
  id: string,
  _: RouteFormState,
  form: FormData,
): Promise<RouteFormState> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: routeErrorFa('file_required') };
  const body = new FormData();
  const caption = text(form.get('caption'));
  if (caption) body.set('caption', caption);
  body.set('file', file, file.name); // file last: the API reads fields before the file stream
  const r = await send(`/admin/routes/${id}/photos`, { method: 'POST', body });
  if (r.error) return r;
  revalidatePath(`/routes/${id}`);
  return { ok: 'عکس اضافه شد.' };
}

export async function deleteRoutePhotoAction(
  id: string,
  photoId: string,
  _: RouteFormState,
): Promise<RouteFormState> {
  const r = await send(`/admin/route-photos/${photoId}`, { method: 'DELETE' });
  revalidatePath(`/routes/${id}`);
  return r;
}

export async function moderateReviewAction(
  { kind, id, version }: { kind: ReviewKind; id: string; version: string },
  _: RouteFormState,
  form: FormData,
): Promise<RouteFormState> {
  const parsed = moderateReviewBodySchema.safeParse({
    decision: form.get('decision'),
    version,
    reason: text(form.get('reason')) ?? '',
  });
  if (!parsed.success) return { error: 'برای رد کردن، دلیل را بنویس (دست‌کم ۳ حرف).' };
  const r = await send(`/admin/reviews/${kind}/${id}/moderation`, json('POST', parsed.data));
  if (r.error) return r;
  revalidatePath('/moderation/reviews');
  return {};
}
