'use client';

import type { LoginState } from '@ride/bff';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { loginAction } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {
    step: 'phone',
  });

  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      {state.step === 'phone' ? (
        <>
          <Field label="شماره موبایل" htmlFor="phone" hint="مثل ۰۹۱۲۱۲۳۴۵۶۷">
            <Input
              id="phone"
              name="phone"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              required
              autoFocus
            />
          </Field>
          <Button type="submit" disabled={pending} className="w-full">
            ارسال کد
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-zinc-600">
            کد پیامک‌شده به <span dir="ltr">{state.phone}</span> را وارد کن.
          </p>
          <Field label="کد ورود" htmlFor="code">
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              required
              autoFocus
            />
          </Field>
          <Button type="submit" disabled={pending} className="w-full">
            ورود
          </Button>
          <div className="flex justify-between text-sm">
            <button
              type="submit"
              name="intent"
              value="resend"
              formNoValidate
              className="text-orange-800 underline"
            >
              ارسال دوباره‌ی کد
            </button>
            <button
              type="submit"
              name="intent"
              value="restart"
              formNoValidate
              className="text-zinc-600 underline"
            >
              تغییر شماره
            </button>
          </div>
        </>
      )}
    </form>
  );
}
