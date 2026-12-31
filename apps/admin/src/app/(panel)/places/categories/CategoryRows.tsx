'use client';

import type { PlaceCategory } from '@ride/shared';
import { toPersianDigits } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
  type FormState,
} from '../actions';

type Row = PlaceCategory & { placeCount: number };

function CategoryRow({ c, canWrite }: { c: Row; canWrite: boolean }) {
  const [state, save, saving] = useActionState(updateCategoryAction.bind(null, c.key), {});
  const [delState, del, deleting] = useActionState(deleteCategoryAction.bind(null, c.key), {});
  return (
    <tr data-testid={`category-${c.key}`}>
      <td dir="ltr">{c.key}</td>
      <td>
        <form action={save} className="flex min-w-96 gap-2">
          <Input
            name="nameFa"
            aria-label={`نام دسته‌ی ${c.key}`}
            defaultValue={c.nameFa}
            disabled={!canWrite}
          />
          <Input
            name="order"
            aria-label={`ترتیب دسته‌ی ${c.key}`}
            defaultValue={c.order}
            dir="ltr"
            className="w-20!"
            disabled={!canWrite}
          />
          {canWrite && (
            <Button type="submit" variant="secondary" disabled={saving}>
              ذخیره
            </Button>
          )}
        </form>
        {(state.error || delState.error) && <Alert>{state.error ?? delState.error}</Alert>}
      </td>
      <td>{toPersianDigits(String(c.placeCount))}</td>
      <td>
        {canWrite && (
          <form action={del}>
            <Button type="submit" variant="quietDanger" disabled={deleting}>
              حذف
            </Button>
          </form>
        )}
      </td>
    </tr>
  );
}

export function CategoryRows({ rows, canWrite }: { rows: Row[]; canWrite: boolean }) {
  const [state, create, creating] = useActionState<FormState, FormData>(createCategoryAction, {});
  return (
    <div className="space-y-6">
      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>کلید</th>
              <th>نام و ترتیب</th>
              <th>تعداد مکان</th>
              <th aria-label="حذف" />
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <CategoryRow key={c.key} c={c} canWrite={canWrite} />
            ))}
          </tbody>
        </table>
      </div>
      {canWrite && (
        <form
          action={create}
          className="card grid grid-cols-1 gap-4 p-4 md:grid-cols-5 md:items-end"
        >
          <Field label="کلید (انگلیسی)" htmlFor="key" error={state.fieldErrors?.key}>
            <Input id="key" name="key" dir="ltr" placeholder="viewpoint" required />
          </Field>
          <Field label="نام دسته" htmlFor="nameFa" error={state.fieldErrors?.nameFa}>
            <Input id="nameFa" name="nameFa" required />
          </Field>
          <Field label="آیکن" htmlFor="icon" error={state.fieldErrors?.icon}>
            <Input id="icon" name="icon" dir="ltr" placeholder="mountain" required />
          </Field>
          <Field label="ترتیب" htmlFor="order" error={state.fieldErrors?.order}>
            <Input id="order" name="order" dir="ltr" defaultValue="100" />
          </Field>
          <Button type="submit" disabled={creating}>
            افزودن دسته
          </Button>
          {state.error && (
            <div className="md:col-span-5">
              <Alert>{state.error}</Alert>
            </div>
          )}
          {state.ok && (
            <div className="md:col-span-5">
              <Alert tone="info">{state.ok}</Alert>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
