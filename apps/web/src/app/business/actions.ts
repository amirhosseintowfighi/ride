'use server';

import { ApiError } from '@ride/bff';
import {
  businessBodySchema,
  claimBodySchema,
  claimPhotoPurposeSchema,
  errorCodeFa,
  replyBodySchema,
  toLatinDigits,
  writeHours,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { session } from '@/lib/session';

/** null = not sent yet */
export type Sent = { error: string; code?: string } | { ok: true } | null;

const PROBLEM_FA: Record<string, string> = {
  name: 'نام را بنویس.',
  contactPhone: 'شماره‌ی تماس درست نیست.',
  phone: 'تلفن درست نیست. مثل ۰۲۱۱۲۳۴۵۶۷۸ بنویس.',
  lat: 'جای مکان را روی نقشه بزن.',
  lon: 'جای مکان را روی نقشه بزن.',
  categoryKey: 'نوع مکان را انتخاب کن.',
  openingHours: 'روزهای باز و هر دو ساعت را پر کن.',
  proof: 'یکی از سه راه را انتخاب کن.',
  number: 'شماره‌ای را که می‌گویی درست بنویس. مثل ۰۲۱۱۲۳۴۵۶۷۸.',
  text: 'پاسخ را بنویس (تا ۵۰۰ حرف).',
};
const invalid = (issues: { path: PropertyKey[] }[]) => ({
  error: PROBLEM_FA[String(issues[0]?.path.at(-1))] ?? errorCodeFa('validation_error'),
});

function failed(e: unknown): Sent {
  if (!(e instanceof ApiError)) throw e; // Next's own redirects come through here too
  return {
    code: e.code,
    error: e.code === 'already_exists' ? 'برای این مکان یک درخواست باز داری.' : errorCodeFa(e.code),
  };
}

async function send(path: string, init: RequestInit): Promise<Sent> {
  try {
    await session.apiForAction(path, init);
    return { ok: true };
  } catch (e) {
    return failed(e);
  }
}
const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export async function saveBusinessAction(form: FormData): Promise<Sent> {
  const body = businessBodySchema.safeParse({
    name: text(form, 'name'),
    contactPhone: text(form, 'contactPhone'),
  });
  if (!body.success) return invalid(body.error.issues);
  const r = await send('/business', { method: 'PUT', body: JSON.stringify(body.data) });
  revalidatePath('/business');
  return r;
}

function hoursOf(form: FormData): string | null {
  const kind = text(form, 'hours');
  if (kind === 'none') return null;
  if (kind === 'always') return '24/7';
  if (kind === 'keep') return text(form, 'hoursNow');
  // '' is refused by the schema, with a sentence about the hours
  return (
    writeHours({
      days: form.getAll('days').map(String),
      from: text(form, 'from'),
      to: text(form, 'to'),
    }) ?? ''
  );
}

/** a claim on a place, a new place, or a change to an own one */
export async function claimAction(
  target: { kind: 'new' } | { kind: 'existing' | 'edit'; placeId: string },
  form: FormData,
): Promise<Sent> {
  const number = (key: string) => (text(form, key) ? Number(text(form, key)) : undefined);
  const body = claimBodySchema.safeParse({
    ...target,
    evidence: text(form, 'evidence'),
    ...(target.kind !== 'edit' && {
      proof: { kind: text(form, 'proof'), number: text(form, 'proofNumber') },
    }),
    dispute: form.get('dispute') === 'yes',
    ...(target.kind !== 'existing' && {
      fields: {
        categoryKey: text(form, 'categoryKey'),
        name: text(form, 'name'),
        lat: number('lat'),
        lon: number('lon'),
        address: text(form, 'address') || null,
        phone: toLatinDigits(text(form, 'phone')) || null,
        openingHours: hoursOf(form),
      },
    }),
  });
  if (!body.success) return invalid(body.error.issues);
  let id: string;
  try {
    ({ id } = await session.apiForAction<{ id: string }>('/business/claims', {
      method: 'POST',
      body: JSON.stringify(body.data),
    }));
  } catch (e) {
    return failed(e);
  }
  redirect(`/business/claims/${id}`);
}

export async function claimPhotoAction(id: string, form: FormData): Promise<Sent> {
  const purpose = claimPhotoPurposeSchema.safeParse(form.get('purpose'));
  const file = form.get('file');
  if (!purpose.success || !(file instanceof File) || !file.size)
    return { error: 'یک عکس انتخاب کن.' };
  const body = new FormData();
  body.append('file', file);
  const r = await send(
    `/business/claims/${encodeURIComponent(id)}/photos?purpose=${purpose.data}`,
    { method: 'POST', body },
  );
  revalidatePath(`/business/claims/${id}`);
  return r;
}

export async function withdrawClaimAction(id: string): Promise<Sent> {
  const r = await send(`/business/claims/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (r && 'error' in r) return r;
  redirect('/business');
}

export async function replyAction(
  { placeId, reviewId }: { placeId: string; reviewId: string },
  form: FormData,
): Promise<Sent> {
  const path = `/business/places/${encodeURIComponent(placeId)}/reviews/${encodeURIComponent(reviewId)}/reply`;
  let r: Sent;
  if (form.get('intent') === 'delete') r = await send(path, { method: 'DELETE' });
  else {
    const body = replyBodySchema.safeParse({ text: text(form, 'text') });
    if (!body.success) return invalid(body.error.issues);
    r = await send(path, { method: 'PUT', body: JSON.stringify(body.data) });
  }
  revalidatePath(`/business/places/${placeId}`);
  return r;
}
