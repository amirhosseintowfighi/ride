'use client';

import { AD_SLOTS_FA, jalaliDayNumeric, type AdminAd, type AdSlot } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { deleteAdAction, saveAdAction, slotAction, type AdFormState } from './actions';

/** From and to, as Jalali days. */
export function PeriodFields({
  prefix,
  state,
  saved,
}: {
  prefix: string;
  state: AdFormState;
  saved?: { startsOn: string; endsOn: string } | null;
}) {
  return (['startsOn', 'endsOn'] as const).map((name) => (
    <Field
      key={name}
      label={name === 'startsOn' ? 'از روز' : 'تا روز (خودش هم حساب است)'}
      htmlFor={`${prefix}-${name}`}
      error={state.fieldErrors?.[name]}
      hint="شمسی، مثل ۱۴۰۵/۱۰/۰۵"
    >
      <Input
        id={`${prefix}-${name}`}
        name={name}
        dir="ltr"
        defaultValue={state.values?.[name] ?? (saved ? jalaliDayNumeric(saved[name]) : '')}
      />
    </Field>
  ));
}

export function AdForm({ ad }: { ad?: AdminAd }) {
  const [state, action, pending] = useActionState(saveAdAction.bind(null, ad?.id ?? null), {});
  const id = ad?.id ?? 'new';
  const slots = state.slots ?? ad?.slots ?? [];
  const field = (name: 'advertiser' | 'title' | 'body' | 'url', label: string, hint?: string) => (
    <Field
      label={label}
      htmlFor={`${id}-${name}`}
      error={state.fieldErrors?.[name]}
      {...(hint && { hint })}
    >
      <Input
        id={`${id}-${name}`}
        name={name}
        {...(name === 'url' && { dir: 'ltr' })}
        defaultValue={state.values?.[name] ?? ad?.[name] ?? ''}
      />
    </Field>
  );
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      <fieldset disabled={pending} className="grid gap-4 md:grid-cols-2">
        {field('advertiser', 'سفارش‌دهنده', 'کنار کلمه‌ی «تبلیغ» نشان داده می‌شود')}
        {field('title', 'عنوان')}
        {field('body', 'توضیح (اختیاری)')}
        {field('url', 'پیوند')}
        <PeriodFields prefix={id} state={state} saved={ad} />
        <fieldset className="space-y-2 md:col-span-2">
          <legend className="text-sm font-medium">کجا نشان داده شود</legend>
          <div className="flex flex-wrap gap-4">
            {Object.entries(AD_SLOTS_FA).map(([slot, fa]) => (
              <label key={slot} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="slots"
                  value={slot}
                  defaultChecked={slots.includes(slot as AdSlot)}
                />
                {fa}
              </label>
            ))}
          </div>
          {state.fieldErrors?.slots && (
            <p className="text-xs text-red-700">{state.fieldErrors.slots}</p>
          )}
        </fieldset>
      </fieldset>
      <Button type="submit" disabled={pending}>
        {ad ? 'ذخیره' : 'ثبت تبلیغ'}
      </Button>
    </form>
  );
}

export function DeleteAd({ id }: { id: string }) {
  const [state, action, pending] = useActionState(deleteAdAction.bind(null, id), {});
  return (
    <form action={action} className="mt-3">
      {state.error && <Alert>{state.error}</Alert>}
      <Button type="submit" variant="danger" disabled={pending}>
        حذف
      </Button>
    </form>
  );
}

export function SlotSwitch({ slot, enabled }: { slot: AdSlot; enabled: boolean }) {
  const [state, action, pending] = useActionState(slotAction.bind(null, slot, !enabled), {});
  return (
    <form action={action}>
      {state.error && <Alert>{state.error}</Alert>}
      <Button type="submit" variant="secondary" disabled={pending}>
        {enabled ? 'خاموش کن' : 'روشن کن'}
      </Button>
    </form>
  );
}
