'use client';

import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { createRouteAction } from '../actions';

export function NewRouteForm() {
  const [state, action, pending] = useActionState(createRouteAction, {});
  return (
    <form action={action} className="card max-w-lg space-y-4 p-6">
      {state.error && <Alert>{state.error}</Alert>}
      <Field label="عنوان" htmlFor="title">
        <Input id="title" name="title" defaultValue={String(state.values?.title ?? '')} required />
      </Field>
      <Field label="نشانی انگلیسی" htmlFor="slug" hint="مثلاً chalus-road؛ بعداً عوض نمی‌شود">
        <Input
          id="slug"
          name="slug"
          dir="ltr"
          defaultValue={String(state.values?.slug ?? '')}
          required
        />
      </Field>
      <Button type="submit" disabled={pending}>
        ساختن پیش‌نویس
      </Button>
    </form>
  );
}
