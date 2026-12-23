'use client';

import type { AdminPlacePhoto } from '@ride/shared';
import { formatJalaliDate } from '@ride/shared';
import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, Button, Input } from '@/components/ui';
import { moderatePhotoAction } from '../places/actions';

type Item = AdminPlacePhoto & { placeId: string; placeName: string };

export function ModerationCard({ item, canModerate }: { item: Item; canModerate: boolean }) {
  const [state, action, pending] = useActionState(moderatePhotoAction.bind(null, item.id), {});
  return (
    <li
      className="space-y-2 rounded-md border border-zinc-200 bg-white p-3"
      data-testid="queue-item"
    >
      {/* plain img: staff-only proxy route, no image optimiser */}
      <img
        src={`/photos/${item.id}/${item.mediumUrl ? 'medium' : 'original'}`}
        alt={item.caption ?? `عکس ${item.placeName}`}
        className="h-48 w-full rounded object-cover"
      />
      <p className="text-sm">
        <Link href={`/places/${item.placeId}`} className="text-orange-800 hover:underline">
          {item.placeName}
        </Link>
        <span className="text-zinc-500"> · {formatJalaliDate(new Date(item.createdAt))}</span>
      </p>
      {item.caption && <p className="text-sm text-zinc-600">{item.caption}</p>}
      {item.rejectReason && <p className="text-sm text-red-700">دلیل رد: {item.rejectReason}</p>}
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
            className="w-48 flex-1"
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
