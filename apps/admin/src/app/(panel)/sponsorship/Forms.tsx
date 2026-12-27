'use client';

import { toPersianDigits, type SponsorshipCaps, type SponsorshipPackage } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { saveCapsAction, savePackageAction, type FormState } from './actions';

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
      </fieldset>
      <Button type="submit" disabled={pending}>
        {now ? 'ذخیره' : 'ساختن بسته'}
      </Button>
    </form>
  );
}

export function CapsForm({ caps }: { caps: SponsorshipCaps }) {
  const [state, action, pending] = useActionState(saveCapsAction, {});
  const v = state.values;
  return (
    <form action={action} className="space-y-4">
      <Result state={state} />
      <fieldset disabled={pending} className="grid gap-4 md:grid-cols-2">
        <Field
          label="نشان در هر فهرست یا نمای نقشه"
          htmlFor="cap-answer"
          hint="بقیه نتیجه‌ی معمولی‌اند و نوبتشان روز دیگر می‌رسد"
        >
          <Input
            id="cap-answer"
            name="maxPerAnswer"
            inputMode="numeric"
            defaultValue={v?.maxPerAnswer ?? fa(caps.maxPerAnswer)}
          />
        </Field>
        <Field
          label="کمپین هم‌زمان در هر منطقه"
          htmlFor="cap-region"
          hint="جاهایی که منطقه‌شان را نداریم با هم یک منطقه حساب می‌شوند"
        >
          <Input
            id="cap-region"
            name="maxPerRegion"
            inputMode="numeric"
            defaultValue={v?.maxPerRegion ?? fa(caps.maxPerRegion)}
          />
        </Field>
      </fieldset>
      <Button type="submit" disabled={pending}>
        ذخیره‌ی سقف‌ها
      </Button>
    </form>
  );
}
