'use client';

import type { AdminPlacePhoto } from '@ride/shared';
import { formatJalaliDate } from '@ride/shared';
import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, Button, Input, Warn } from '@/components/ui';
import { moderatePhotoAction } from '../places/actions';

type Item = AdminPlacePhoto & { placeId: string; placeName: string };

export function ModerationCard({ item, canModerate }: { item: Item; canModerate: boolean }) {
  const [state, action, pending] = useActionState(moderatePhotoAction.bind(null, item.id), {});
  return (
    <li className="card space-y-3 p-4" data-testid="queue-item">
      {/* plain img: staff-only proxy route, no image optimiser */}
      <img
        src={`/photos/${item.id}/${item.mediumUrl ? 'medium' : 'original'}`}
        alt={item.caption ?? `عکس ${item.placeName}`}
        className="h-48 w-full rounded-control object-cover"
      />
      <p>
        <Link href={`/places/${item.placeId}`} className="link">
          {item.placeName}
        </Link>
        <span className="text-muted"> · {formatJalaliDate(new Date(item.createdAt))}</span>
      </p>
      {item.caption && <p className="text-muted">{item.caption}</p>}
      {item.rejectReason && <Warn>دلیل رد: {item.rejectReason}</Warn>}
      {state.error && <Alert>{state.error}</Alert>}
      {canModerate && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <Button type="submit" name="decision" value="approved" disabled={pending}>
            تأیید
          </Button>
          <Input
            name="reason"
            aria-label={`دلیل رد عکس ${item.placeName}`}
            placeholder="دلیل رد"
            className="w-48! flex-1"
          />
          <Button
            type="submit"
            name="decision"
            value="rejected"
            variant="danger"
            disabled={pending}
          >
            رد
          </Button>
        </form>
      )}
    </li>
  );
}
