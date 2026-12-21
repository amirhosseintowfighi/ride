'use client';

import type { MotorcycleModel } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input, Select } from '@/components/ui';
import type { FormState } from './actions';
import { CATEGORY_FA, NUMBER_FIELDS } from './fields';

interface Props {
  model?: MotorcycleModel;
  action: (state: FormState, form: FormData) => Promise<FormState>;
  deleteAction?: (state: FormState) => Promise<FormState>;
  readOnly: boolean;
}

export function ModelForm({ model, action, deleteAction, readOnly }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const [delState, delAction, deleting] = useActionState(
    deleteAction ?? (async (s: FormState) => s),
    {},
  );
  const err = (n: string) => state.fieldErrors?.[n];
  const d = (v: unknown, fallback = '') => (v === null || v === undefined ? fallback : String(v));
  // last submitted values win over the saved model: React resets the form after an action
  const sv = state.values;
  const val = <K extends keyof MotorcycleModel>(k: K): unknown => (sv ? sv[k] : model?.[k]);

  return (
    <div className="space-y-6">
      {(state.error || delState.error) && <Alert>{state.error ?? delState.error}</Alert>}
      {readOnly && <Alert tone="info">نقش شما فقط خواندن است.</Alert>}
      <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <fieldset disabled={readOnly || pending} className="contents">
          <Field label="سازنده" htmlFor="make" error={err('make')}>
            <Input id="make" name="make" dir="ltr" defaultValue={d(val('make'))} required />
          </Field>
          <Field label="مدل" htmlFor="model" error={err('model')}>
            <Input id="model" name="model" dir="ltr" defaultValue={d(val('model'))} required />
          </Field>
          <Field label="دسته" htmlFor="category" error={err('category')}>
            <Select id="category" name="category" defaultValue={d(val('category'), 'adventure')}>
              {Object.entries(CATEGORY_FA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="منبع پارامترها"
            htmlFor="paramSource"
            error={err('paramSource')}
            hint="CdA و ضرایب را سازنده‌ها معمولاً منتشر نمی‌کنند"
          >
            <Select
              id="paramSource"
              name="paramSource"
              defaultValue={d(val('paramSource'), 'estimate')}
            >
              <option value="estimate">تخمین مهندسی</option>
              <option value="manufacturer">داده‌ی سازنده</option>
            </Select>
          </Field>
          {NUMBER_FIELDS.map((f) => (
            <Field
              key={f.name}
              label={f.label}
              htmlFor={f.name}
              error={err(f.name)}
              hint={'hint' in f ? f.hint : undefined}
            >
              <Input
                id={f.name}
                name={f.name}
                inputMode="decimal"
                dir="ltr"
                defaultValue={d(
                  val(f.name),
                  f.name === 'reserveFraction'
                    ? '0.15'
                    : f.name === 'auxPowerW'
                      ? '150'
                      : f.name === 'idleLph'
                        ? '0.6'
                        : '',
                )}
                required={!('optional' in f)}
              />
            </Field>
          ))}
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              type="checkbox"
              name="massIncludesFuel"
              defaultChecked={(val('massIncludesFuel') as boolean | undefined) ?? true}
            />
            وزن اعلام‌شده با سوخت است (وزن آماده‌ی حرکت)
          </label>
          <Field
            label="منبع مشخصات (لینک برگه‌ی مشخصات سازنده)"
            htmlFor="specSource"
            error={err('specSource')}
          >
            <Input
              id="specSource"
              name="specSource"
              dir="ltr"
              defaultValue={d(val('specSource'))}
            />
          </Field>
          <Field label="یادداشت" htmlFor="notes" error={err('notes')}>
            <Input id="notes" name="notes" defaultValue={d(val('notes'))} />
          </Field>
          {!readOnly && (
            <div className="md:col-span-2">
              <Button type="submit">{model ? 'ذخیره‌ی تغییرات' : 'افزودن مدل'}</Button>
            </div>
          )}
        </fieldset>
      </form>
      {model && deleteAction && !readOnly && (
        <form action={delAction}>
          <Button variant="danger" type="submit" disabled={deleting}>
            حذف مدل
          </Button>
        </form>
      )}
    </div>
  );
}
