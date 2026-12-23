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
    <tr className="border-b border-zinc-100 align-top" data-testid={`category-${c.key}`}>
      <td className="p-2" dir="ltr">
        {c.key}
      </td>
      <td className="p-2">
        <form action={save} className="flex gap-2">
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
            className="w-20"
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
      <td className="p-2">{toPersianDigits(String(c.placeCount))}</td>
      <td className="p-2">
        {canWrite && (
          <form action={del}>
            <button type="submit" disabled={deleting} className="text-sm text-red-700 underline">
              حذف
            </button>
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
      <table className="w-full bg-white text-sm">
        <thead className="text-zinc-500">
          <tr className="border-b">
            <th className="p-2 text-start">کلید</th>
            <th className="p-2 text-start">نام و ترتیب</th>
            <th className="p-2 text-start">تعداد مکان</th>
            <th className="p-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <CategoryRow key={c.key} c={c} canWrite={canWrite} />
          ))}
        </tbody>
      </table>
      {canWrite && (
        <form action={create} className="grid grid-cols-1 gap-3 md:grid-cols-5 md:items-end">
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
