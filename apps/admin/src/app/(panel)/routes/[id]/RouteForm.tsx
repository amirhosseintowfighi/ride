'use client';

import { ROUTE_TAGS_FA, SEASONS_FA, toPersianDigits, type AdminRoute } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input, Select } from '@/components/ui';
import { updateRouteAction } from '../actions';

const LEVELS = Array.from({ length: 19 }, (_, i) => 1 + i / 2);

export function RouteForm({ route, readOnly }: { route: AdminRoute; readOnly: boolean }) {
  const [state, action, pending] = useActionState(updateRouteAction.bind(null, route.id), {});
  // the last submitted values, else the saved route (React resets the form after an action)
  const v = (state.values ?? route) as AdminRoute;
  const boxes = (name: 'tags' | 'seasons', labels: Record<string, string>) => (
    <div className="flex flex-wrap gap-4">
      {Object.entries(labels).map(([k, fa]) => (
        <label key={k} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name={name}
            value={k}
            defaultChecked={(v[name] as string[]).includes(k)}
          />
          {fa}
        </label>
      ))}
    </div>
  );
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">مشخصات</h2>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      {readOnly && <Alert tone="info">نقش شما فقط خواندن است.</Alert>}
      <form action={action}>
        <fieldset disabled={readOnly || pending} className="space-y-4">
          <Field label="عنوان" htmlFor="title">
            <Input id="title" name="title" defaultValue={v.title} required />
          </Field>
          <Field label="توضیح مسیر" htmlFor="summary">
            <textarea
              id="summary"
              name="summary"
              rows={3}
              defaultValue={v.summary ?? ''}
              className="w-full rounded-md border border-zinc-300 bg-white p-3 text-sm"
            />
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">ویژگی‌ها</legend>
            {boxes('tags', ROUTE_TAGS_FA)}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">فصل‌های مناسب</legend>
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
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="premium" defaultChecked={v.premium} />
            مسیر ویژه‌ی مشترک‌ها
          </label>
          {!readOnly && <Button type="submit">ذخیره‌ی تغییرات</Button>}
        </fieldset>
      </form>
    </section>
  );
}
