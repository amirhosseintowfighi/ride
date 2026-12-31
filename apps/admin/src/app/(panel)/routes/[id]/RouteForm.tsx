'use client';

import { ROUTE_TAGS_FA, SEASONS_FA, toPersianDigits, type AdminRoute } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Checkbox, Field, Input, Section, Select, Textarea } from '@/components/ui';
import { updateRouteAction } from '../actions';

const LEVELS = Array.from({ length: 19 }, (_, i) => 1 + i / 2);

export function RouteForm({ route, readOnly }: { route: AdminRoute; readOnly: boolean }) {
  const [state, action, pending] = useActionState(updateRouteAction.bind(null, route.id), {});
  // the last submitted values, else the saved route (React resets the form after an action)
  const v = (state.values ?? route) as AdminRoute;
  const boxes = (name: 'tags' | 'seasons', labels: Record<string, string>) => (
    <div className="flex flex-wrap gap-x-6">
      {Object.entries(labels).map(([k, fa]) => (
        <Checkbox key={k} name={name} value={k} defaultChecked={(v[name] as string[]).includes(k)}>
          {fa}
        </Checkbox>
      ))}
    </div>
  );
  return (
    <Section title="مشخصات">
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      {readOnly && <Alert tone="info">نقش شما فقط خواندن است.</Alert>}
      <form action={action} className="card p-6">
        <fieldset disabled={readOnly || pending} className="space-y-4">
          <Field label="عنوان" htmlFor="title">
            <Input id="title" name="title" defaultValue={v.title} required />
          </Field>
          <Field label="توضیح مسیر" htmlFor="summary">
            <Textarea id="summary" name="summary" rows={3} defaultValue={v.summary ?? ''} />
          </Field>
          <fieldset>
            <legend className="font-medium">ویژگی‌ها</legend>
            {boxes('tags', ROUTE_TAGS_FA)}
          </fieldset>
          <fieldset>
            <legend className="font-medium">فصل‌های مناسب</legend>
            {boxes('seasons', SEASONS_FA)}
          </fieldset>
          <Field
            label="سختی دستی"
            htmlFor="difficultyOverride"
            hint="اگر انتخاب شود، به‌جای عدد محاسبه‌شده نشان داده می‌شود"
          >
            <Select
              id="difficultyOverride"
              name="difficultyOverride"
              defaultValue={v.difficultyOverride ?? ''}
            >
              <option value="">همان محاسبه‌شده</option>
              {LEVELS.map((n) => (
                <option key={n} value={n}>
                  {toPersianDigits(String(n).replace('.', '٫'))}
                </option>
              ))}
            </Select>
          </Field>
          {!readOnly && <Button type="submit">ذخیره‌ی تغییرات</Button>}
        </fieldset>
      </form>
    </Section>
  );
}
