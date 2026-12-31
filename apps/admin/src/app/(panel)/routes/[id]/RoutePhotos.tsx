'use client';

import type { AdminRoute } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Empty, Field, FileInput, Input, Section } from '@/components/ui';
import { deleteRoutePhotoAction, uploadRoutePhotoAction } from '../actions';

export function RoutePhotos({ route, canWrite }: { route: AdminRoute; canWrite: boolean }) {
  const [state, action, pending] = useActionState(uploadRoutePhotoAction.bind(null, route.id), {});
  return (
    <Section
      title="عکس‌ها"
      note="عکس اول، عکس روی فهرست است. اطلاعات EXIF و موقعیت GPS هنگام بارگذاری پاک می‌شود. فقط عکسی که حق انتشارش را داری."
    >
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      {canWrite && (
        <form action={action} className="card flex flex-wrap items-end gap-4 p-4">
          <Field label="فایل عکس" htmlFor="file">
            <FileInput id="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif" />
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
        <Empty>هنوز عکسی ندارد.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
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
    </Section>
  );
}

function Photo(p: { routeId: string; id: string; caption: string | null; canWrite: boolean }) {
  const [state, action, pending] = useActionState(
    deleteRoutePhotoAction.bind(null, p.routeId, p.id),
    {},
  );
  return (
    <li className="card space-y-2 p-2" data-testid="photo">
      {/* plain img: staff-only proxy route, no image optimiser */}
      <img
        src={`/route-photos/${p.id}/thumb`}
        alt={p.caption ?? 'عکس مسیر'}
        className="h-32 w-full rounded-control object-cover"
      />
      {p.caption && <p className="text-caption text-muted">{p.caption}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {p.canWrite && (
        <form action={action}>
          <Button type="submit" variant="quietDanger" disabled={pending}>
            حذف عکس
          </Button>
        </form>
      )}
    </li>
  );
}
