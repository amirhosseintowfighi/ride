'use server';

import { ApiError } from '@ride/bff';
import {
  campaignBodySchema,
  creditBodySchema,
  errorCodeFa,
  type OwnerAction,
  type Payment,
} from '@ride/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { session } from '@/lib/session';
import type { Sent } from '../actions';

const PROBLEM_FA: Record<string, string> = {
  label: 'متن کنار نشان را بنویس (تا ۶۰ حرف).',
  packageId: 'یک بسته انتخاب کن.',
  placeId: 'مکان را انتخاب کن.',
};
async function call<T>(path: string, init: RequestInit): Promise<T | { error: string }> {
  try {
    return await session.apiForAction<T>(path, init);
  } catch (e) {
    if (e instanceof ApiError) return { error: errorCodeFa(e.code) };
    throw e; // Next's own redirects come through here too
  }
}
const isError = (r: unknown): r is { error: string } =>
  typeof r === 'object' && r !== null && 'error' in r;
const post = (body?: object): RequestInit => ({
  method: 'POST',
  ...(body && { body: JSON.stringify(body) }),
});

/** a draft to pay, or with `creditOf` a campaign paid with the days left of that one */
export async function draftAction(creditOf: string | null, form: FormData): Promise<Sent> {
  const body = (creditOf ? creditBodySchema : campaignBodySchema).safeParse(
    Object.fromEntries(
      ['placeId', 'packageId', 'label', 'startsOn'].map((k) => [k, form.get(k) ?? '']),
    ),
  );
  if (!body.success)
    return {
      error: PROBLEM_FA[String(body.error.issues[0]?.path[0])] ?? errorCodeFa('validation_error'),
    };
  const r = await call<{ id: string }>(
    creditOf ? `/business/campaigns/${encodeURIComponent(creditOf)}/credit` : '/business/campaigns',
    post(body.data),
  );
  if (isError(r)) return r;
  redirect(`/business/sponsorship/${r.id}`);
}

export async function payAction(id: string): Promise<Sent> {
  const r = await call<{ url: string }>(
    `/business/campaigns/${encodeURIComponent(id)}/pay`,
    post(),
  );
  if (isError(r)) return r;
  redirect(r.url);
}

export async function ownerAction(id: string, action: OwnerAction): Promise<Sent> {
  const path = `/business/campaigns/${encodeURIComponent(id)}/action`;
  const r = await call<undefined>(path, post({ action }));
  if (isError(r)) return r;
  revalidatePath('/business/sponsorship', 'layout');
  return { ok: true };
}

export async function deleteDraftAction(id: string): Promise<Sent> {
  const r = await call(`/business/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (isError(r)) return r;
  redirect('/business/sponsorship');
}

/** the button on the page of the mock bank */
export async function sampleBankAction(paymentId: string, form: FormData): Promise<Sent> {
  const r = await call<Payment>(
    `/business/payments/${encodeURIComponent(paymentId)}/confirm`,
    post({ result: { Status: form.get('Status') === 'OK' ? 'OK' : 'NOK' } }),
  );
  if (isError(r)) return r;
  redirect(`/business/sponsorship/${r.campaignId}${r.status === 'failed' ? '?unpaid=1' : ''}`);
}
