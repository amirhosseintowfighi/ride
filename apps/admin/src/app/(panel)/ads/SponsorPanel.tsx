'use client';

import type { AdminSponsoredPlace } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { sponsorAction, unsponsorAction } from './actions';
import { countsFa, periodFa } from './fields';
import { PeriodFields } from './Forms';

/** Paid, so it is kept apart from the place's own form and from «تأییدشده». */
export function SponsorPanel({
  placeId,
  now,
  canWrite,
}: {
  placeId: string;
  now: AdminSponsoredPlace | null;
  canWrite: boolean;
}) {
  const [state, save, saving] = useActionState(sponsorAction.bind(null, placeId), {});
  const [removed, remove, removing] = useActionState(unsponsorAction.bind(null, placeId), {});
  if (!canWrite && !now) return null;
  return (
    <section className="space-y-4" data-testid="sponsor">
      <h2 className="text-lg font-bold">سپانسری</h2>
      <p className="text-sm text-zinc-500">
        با نشان «سپانسری» در نتیجه‌ها دیده می‌شود. جای مکان در فهرست با پول عوض نمی‌شود.
      </p>
      {now && (
        <p className="text-sm">
          {periodFa(now)} · {countsFa(now)}
        </p>
      )}
      {(state.error ?? removed.error) && <Alert>{state.error ?? removed.error}</Alert>}
      {canWrite && (
        <form action={save} className="space-y-4">
          <fieldset disabled={saving} className="grid gap-4 md:grid-cols-3">
            <Field
              label="متن کنار نشان"
              htmlFor="sponsor-label"
              hint="مثلاً «صبحانه از ۶ صبح»"
              error={state.fieldErrors?.label}
            >
              <Input
                id="sponsor-label"
                name="label"
                defaultValue={state.values?.label ?? now?.label ?? ''}
              />
            </Field>
            <PeriodFields prefix="sponsor" state={state} saved={now} />
          </fieldset>
          <Button type="submit" disabled={saving}>
            ذخیره
          </Button>
        </form>
      )}
      {canWrite && now && (
        <form action={remove}>
          <Button type="submit" variant="danger" disabled={removing}>
            برداشتن نشان
          </Button>
        </form>
      )}
    </section>
  );
}
