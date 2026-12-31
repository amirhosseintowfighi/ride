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
          <p className="text-muted">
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
          <div className="flex flex-wrap justify-between">
            <Button type="submit" name="intent" value="resend" formNoValidate variant="quiet">
              ارسال دوباره‌ی کد
            </Button>
            <Button type="submit" name="intent" value="restart" formNoValidate variant="quiet">
              تغییر شماره
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
