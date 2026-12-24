'use client';

import { formatJalaliDate, toPersianDigits, type AdminReview } from '@ride/shared';
import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, Button, Input } from '@/components/ui';
import { moderateReviewAction } from '../../routes/actions';

export function ReviewCard({
  review: r,
  canModerate,
}: {
  review: AdminReview;
  canModerate: boolean;
}) {
  const [state, action, pending] = useActionState(
    moderateReviewAction.bind(null, { kind: r.kind, id: r.id, version: r.version }),
    {},
  );
  return (
    <li
      className="space-y-2 rounded-md border border-zinc-200 bg-white p-3 text-sm"
      data-testid="queue-item"
    >
      <p>
        <Link href={`/${r.kind}/${r.subjectId}`} className="text-orange-800 hover:underline">
          {r.subjectName}
        </Link>{' '}
        · {toPersianDigits(String(r.stars))} از ۵
      </p>
      <p className="text-zinc-500">
        {r.author ?? 'بدون نام'} · {formatJalaliDate(new Date(r.createdAt))}
      </p>
      {r.photoUrl && (
        <img
          src={`/review-photos/${r.photoUrl.split('/').at(-1)}`}
          alt="عکس نظر"
          className="h-48 w-full rounded object-cover"
        />
      )}
      <p className="whitespace-pre-wrap">{r.text ?? 'بدون متن'}</p>
      {r.rejectReason && <p className="text-red-700">دلیل رد: {r.rejectReason}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {canModerate && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          {r.moderation !== 'approved' && (
            <Button type="submit" name="decision" value="approved" disabled={pending}>
              تأیید
            </Button>
          )}
          {r.moderation !== 'rejected' && (
            <>
              <Input
                name="reason"
                aria-label={`دلیل رد نظر ${r.subjectName}`}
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
            </>
          )}
        </form>
      )}
    </li>
  );
}
