'use client';

import type { AdminPlacePhoto } from '@ride/shared';
import { useActionState } from 'react';
import {
  Alert,
  Button,
  Chip,
  Empty,
  Field,
  FileInput,
  Input,
  Section,
  Warn,
} from '@/components/ui';
import { deletePhotoAction, type FormState } from './actions';
import { MODERATION_FA, MODERATION_TONE } from './fields';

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
    <li className="card space-y-2 p-2" data-testid="photo">
      {/* thumbnails exist once the background job ran; until then show the cleaned original */}
      {/* plain img: staff-only proxy route, no image optimiser */}
      <img
        src={`/photos/${photo.id}/${photo.thumbUrl ? 'thumb' : 'original'}`}
        alt={photo.caption ?? 'عکس مکان'}
        className="h-32 w-full rounded-control object-cover"
      />
      <Chip tone={MODERATION_TONE[photo.moderation]}>{MODERATION_FA[photo.moderation]}</Chip>
      {!photo.thumbUrl && <p className="text-caption text-muted">در حال ساخت تصویر کوچک</p>}
      {photo.rejectReason && <Warn>دلیل رد: {photo.rejectReason}</Warn>}
      {photo.caption && <p className="text-caption text-muted">{photo.caption}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {canWrite && (
        <form action={action}>
          <Button type="submit" variant="quietDanger" disabled={pending}>
            حذف عکس
          </Button>
        </form>
      )}
    </li>
  );
}

export function PhotoPanel({ photos, upload, placeId, canWrite }: Props) {
  const [state, action, pending] = useActionState(upload, {});
  return (
    <Section
      title="عکس‌ها"
      note="اطلاعات EXIF و موقعیت GPS هنگام بارگذاری پاک می‌شود. عکس‌ها تا تأیید ناظر به موتورسوارها نشان داده نمی‌شوند."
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
      {photos.length === 0 ? (
        <Empty>هنوز عکسی ندارد.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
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
    </Section>
  );
}
