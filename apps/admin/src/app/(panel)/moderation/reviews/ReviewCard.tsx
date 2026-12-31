'use client';

import { formatJalaliDate, toPersianDigits, type AdminReview } from '@ride/shared';
import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, Button, Input, Warn } from '@/components/ui';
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
    <li className="card space-y-3 p-4" data-testid="queue-item">
      <p>
        <Link href={`/${r.kind}/${r.subjectId}`} className="link">
          {r.subjectName}
        </Link>{' '}
        · {toPersianDigits(String(r.stars))} از ۵
      </p>
      <p className="text-muted">
        {r.author ?? 'بدون نام'} · {formatJalaliDate(new Date(r.createdAt))}
      </p>
      {r.photoUrl && (
        <img
          src={`/review-photos/${r.photoUrl.split('/').at(-1)}`}
          alt="عکس نظر"
          className="h-48 w-full rounded-control object-cover"
        />
      )}
      <p className="whitespace-pre-wrap">{r.text ?? 'بدون متن'}</p>
      {r.rejectReason && <Warn>دلیل رد: {r.rejectReason}</Warn>}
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
            </>
          )}
        </form>
      )}
    </li>
  );
}
