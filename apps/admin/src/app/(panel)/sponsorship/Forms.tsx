'use client';

import { toPersianDigits, type Limits, type SponsorshipPackage } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { saveLimitsAction, savePackageAction, type FormState } from './actions';
import { LIMITS_FA } from './limits';

const Result = ({ state }: { state: FormState }) => (
  <>
    {state.error && <Alert>{state.error}</Alert>}
    {state.ok && <Alert tone="info">{state.ok}</Alert>}
  </>
);
const fa = (n: number | undefined) => (n === undefined ? '' : toPersianDigits(String(n)));

export function PackageForm({ now }: { now?: SponsorshipPackage }) {
  const [state, action, pending] = useActionState(
    savePackageAction.bind(null, now?.id ?? null),
    {},
  );
  const id = now?.id ?? 'new';
  const v = state.values;
  return (
    <form action={action} className="space-y-4">
      <Result state={state} />
      <fieldset disabled={pending} className="grid gap-4 md:grid-cols-3">
        <Field label="نام بسته" htmlFor={`${id}-name`}>
          <Input id={`${id}-name`} name="name" defaultValue={v?.name ?? now?.name ?? ''} />
        </Field>
        <Field label="چند روز" htmlFor={`${id}-days`}>
          <Input
            id={`${id}-days`}
            name="days"
            inputMode="numeric"
            defaultValue={v?.days ?? fa(now?.days)}
          />
        </Field>
        <Field label="قیمت (تومان)" htmlFor={`${id}-price`}>
          <Input
            id={`${id}-price`}
            name="priceToman"
            inputMode="numeric"
            defaultValue={v?.priceToman ?? fa(now?.priceToman)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="active"
            defaultChecked={v ? v.active === 'on' : (now?.active ?? true)}
          />
          فروخته می‌شود
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="launch"
            defaultChecked={v ? v.launch === 'on' : (now?.launch ?? false)}
          />
          با برچسب «قیمت شروع»
        </label>
      </fieldset>
      <Button type="submit" disabled={pending}>
        {now ? 'ذخیره' : 'ساختن بسته'}
      </Button>
    </form>
  );
}

export function LimitsForm({ limits }: { limits: Limits }) {
  const [state, action, pending] = useActionState(saveLimitsAction, {});
  return (
    <form action={action} className="space-y-4">
      <Result state={state} />
      <fieldset disabled={pending} className="grid gap-4 md:grid-cols-2">
        {(Object.keys(LIMITS_FA) as (keyof Limits)[]).map((k) => (
          <Field key={k} label={LIMITS_FA[k].label} htmlFor={`limit-${k}`} hint={LIMITS_FA[k].hint}>
            <Input
              id={`limit-${k}`}
              name={k}
              inputMode="numeric"
              defaultValue={state.values?.[k] ?? fa(limits[k])}
            />
          </Field>
        ))}
      </fieldset>
      <Button type="submit" disabled={pending}>
        ذخیره‌ی سقف‌ها
      </Button>
    </form>
  );
}
