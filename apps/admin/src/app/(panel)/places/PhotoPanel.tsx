'use client';

import type { AdminPlacePhoto } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input } from '@/components/ui';
import { deletePhotoAction, type FormState } from './actions';
import { MODERATION_FA } from './fields';

interface Props {
  photos: AdminPlacePhoto[];
  upload: (state: FormState, form: FormData) => Promise<FormState>;
  placeId: string;
  canWrite: boolean;
}

function PhotoCard({
  photo,
  remove,
  canWrite,
}: {
  photo: AdminPlacePhoto;
  remove: (state: FormState) => Promise<FormState>;
  canWrite: boolean;
}) {
  const [state, action, pending] = useActionState(remove, {});
  return (
    <li className="space-y-1 rounded-md border border-zinc-200 bg-white p-2" data-testid="photo">
      {/* thumbnails exist once the background job ran; until then show the cleaned original */}
      {/* plain img: staff-only proxy route, no image optimiser */}
      <img
        src={`/photos/${photo.id}/${photo.thumbUrl ? 'thumb' : 'original'}`}
        alt={photo.caption ?? 'عکس مکان'}
        className="h-32 w-full rounded object-cover"
      />
      <p className="text-xs">
        <span className="rounded bg-zinc-100 px-1.5 py-0.5">{MODERATION_FA[photo.moderation]}</span>
        {!photo.thumbUrl && ' · در حال ساخت تصویر کوچک'}
      </p>
      {photo.rejectReason && <p className="text-xs text-red-700">دلیل رد: {photo.rejectReason}</p>}
      {photo.caption && <p className="text-xs text-zinc-600">{photo.caption}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {canWrite && (
        <form action={action}>
          <button type="submit" disabled={pending} className="text-xs text-red-700 underline">
            حذف عکس
          </button>
        </form>
      )}
    </li>
  );
}

export function PhotoPanel({ photos, upload, placeId, canWrite }: Props) {
  const [state, action, pending] = useActionState(upload, {});
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">عکس‌ها</h2>
      <p className="text-sm text-zinc-500">
        اطلاعات EXIF و موقعیت GPS هنگام بارگذاری پاک می‌شود. عکس‌ها تا تأیید ناظر به موتورسوارها
        نشان داده نمی‌شوند.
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
      {photos.length === 0 ? (
        <p className="text-sm text-zinc-500">هنوز عکسی ندارد.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {photos.map((p) => (
            <PhotoCard
              key={p.id}
              photo={p}
              remove={deletePhotoAction.bind(null, placeId, p.id)}
              canWrite={canWrite}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
