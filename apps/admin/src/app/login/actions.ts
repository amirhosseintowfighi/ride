'use server';

import { otpCodeSchema, type TokenPair, iranMobileSchema } from '@ride/shared';
import { redirect } from 'next/navigation';
import { ApiError, isStaff, rawApi, setSession } from '@/lib/session';

export type LoginState =
  | { step: 'phone'; error?: string }
  | { step: 'code'; phone: string; error?: string; resendAfterS?: number };

const ERRORS: Record<string, string> = {
  rate_limited: 'درخواست زیاد بود. کمی صبر کن و دوباره امتحان کن.',
  invalid_code: 'کد درست نیست.',
  code_expired: 'کد منقضی شده. کد تازه بگیر.',
  too_many_attempts: 'تلاش‌ها زیاد شد. کد تازه بگیر.',
  account_banned: 'این حساب مسدود است.',
  account_suspended: 'این حساب موقتاً معلق است.',
  not_staff: 'این شماره دسترسی به پنل مدیریت ندارد.',
  network: 'سرور در دسترس نیست.',
};
const msg = (code: string) => ERRORS[code] ?? 'خطای ناشناخته. دوباره امتحان کن.';

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  if (form.get('intent') === 'restart') return { step: 'phone' };

  if (prev.step === 'phone' || form.get('intent') === 'resend') {
    const phoneInput = prev.step === 'code' ? prev.phone : String(form.get('phone') ?? '');
    const phone = iranMobileSchema.safeParse(phoneInput);
    if (!phone.success) return { step: 'phone', error: 'شماره موبایل معتبر نیست.' };
    try {
      const res = await rawApi('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.data }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        return prev.step === 'code'
          ? { ...prev, error: msg(body.error ?? '') }
          : { step: 'phone', error: msg(body.error ?? '') };
      }
      const { resendAfterS } = (await res.json()) as { resendAfterS: number };
      return { step: 'code', phone: phone.data, resendAfterS };
    } catch {
      return { step: 'phone', error: msg('network') };
    }
  }

  const code = otpCodeSchema.safeParse(String(form.get('code') ?? ''));
  if (!code.success) return { ...prev, error: 'کد ۶ رقمی را وارد کن.' };

  let tokens: TokenPair;
  try {
    const res = await rawApi('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: prev.phone, code: code.data }),
    });
    const body = (await res.json()) as TokenPair & { error?: string };
    if (!res.ok) throw new ApiError(res.status, body.error ?? 'unknown');
    tokens = body;
  } catch (e) {
    return { ...prev, error: msg(e instanceof ApiError ? e.code : 'network') };
  }

  if (!isStaff(tokens.user)) {
    // don't keep a rider session on the admin origin
    await rawApi('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    return { step: 'phone', error: msg('not_staff') };
  }
  await setSession(tokens);
  redirect('/');
}
