'use client';

import type { RouteStatus } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button } from '@/components/ui';
import { setStatusAction } from '../actions';

export function StatusButtons({ id, status }: { id: string; status: RouteStatus }) {
  const [state, action, pending] = useActionState(setStatusAction.bind(null, id), {});
  return (
    <form action={action} className="space-y-2">
      {state.error && <Alert>{state.error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {status !== 'published' && (
          <Button type="submit" name="status" value="published" disabled={pending}>
            انتشار
          </Button>
        )}
        {status === 'published' && (
          <Button type="submit" name="status" value="archived" variant="danger" disabled={pending}>
            بایگانی
          </Button>
        )}
        {status !== 'draft' && (
          <Button type="submit" name="status" value="draft" variant="secondary" disabled={pending}>
            برگشت به پیش‌نویس
          </Button>
        )}
      </div>
    </form>
  );
}
