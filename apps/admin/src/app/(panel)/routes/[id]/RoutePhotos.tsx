'use client';

import type { AdminRoute } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { deleteRoutePhotoAction, uploadRoutePhotoAction } from '../actions';

export function RoutePhotos({ route, canWrite }: { route: AdminRoute; canWrite: boolean }) {
  const [state, action, pending] = useActionState(uploadRoutePhotoAction.bind(null, route.id), {});
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">عکس‌ها</h2>
      <p className="text-sm text-zinc-500">
        عکس اول، عکس روی فهرست است. اطلاعات EXIF و موقعیت GPS هنگام بارگذاری پاک می‌شود. فقط عکسی که
        حق انتشارش را داری.
      </p>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      {canWrite && (
        <form action={action} className="flex flex-wrap items-end gap-3">
          <Field label="فایل عکس" htmlFor="file">
            <input
              id="file"
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="text-sm"
            />
          </Field>
          <Field label="توضیح عکس" htmlFor="caption">
            <Input id="caption" name="caption" />
          </Field>
          <Button type="submit" disabled={pending}>
            بارگذاری عکس
          </Button>
        </form>
      )}
      {route.photos.length === 0 ? (
        <p className="text-sm text-zinc-500">هنوز عکسی ندارد.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {route.photos.map((p) => (
            <Photo
              key={p.id}
              routeId={route.id}
              id={p.id}
              caption={p.caption}
              canWrite={canWrite}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Photo(p: { routeId: string; id: string; caption: string | null; canWrite: boolean }) {
  const [state, action, pending] = useActionState(
    deleteRoutePhotoAction.bind(null, p.routeId, p.id),
    {},
  );
  return (
    <li className="space-y-1 rounded-md border border-zinc-200 bg-white p-2" data-testid="photo">
      {/* plain img: staff-only proxy route, no image optimiser */}
      <img
        src={`/route-photos/${p.id}/thumb`}
        alt={p.caption ?? 'عکس مسیر'}
        className="h-32 w-full rounded object-cover"
      />
      {p.caption && <p className="text-xs text-zinc-600">{p.caption}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {p.canWrite && (
        <form action={action}>
          <button type="submit" disabled={pending} className="text-xs text-red-700 underline">
            حذف عکس
          </button>
        </form>
      )}
    </li>
  );
}
