'use client';
import type { LoginState } from '@ride/bff';
import { toPersianDigits } from '@ride/shared';
import { useActionState } from 'react';
import { button, input, Problem } from '@/components/ui';
import { loginAction } from './actions';

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    loginAction.bind(null, next),
    { step: 'phone' },
  );
  return (
    <form action={action} className="max-w-md space-y-4">
      <Problem>{state.error}</Problem>
      {state.step === 'phone' ? (
        <>
          <label className="block space-y-1">
            <span className="font-medium">شماره موبایل</span>
            <input
              key="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              placeholder="09121234567"
              required
              className={input}
            />
          </label>
          <button type="submit" disabled={pending} className={button.main}>
            ارسال کد
          </button>
        </>
      ) : (
        <>
          <p>
            کد به <bdi dir="ltr">{toPersianDigits(state.phone.replace('+98', '0'))}</bdi> پیامک شد.
          </p>
          <label className="block space-y-1">
            <span className="font-medium">کد ورود</span>
            <input
              key="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              required
              autoFocus
              className={input}
            />
          </label>
          <button type="submit" disabled={pending} className={button.main}>
            ورود
          </button>
          <div className="flex justify-between">
            <button
              type="submit"
              name="intent"
              value="resend"
              formNoValidate
              className={button.quiet}
            >
              ارسال دوباره‌ی کد
            </button>
            <button
              type="submit"
              name="intent"
              value="restart"
              formNoValidate
              className={button.quiet}
            >
              تغییر شماره
            </button>
          </div>
        </>
      )}
    </form>
  );
}
