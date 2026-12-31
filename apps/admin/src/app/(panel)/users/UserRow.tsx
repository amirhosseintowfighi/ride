'use client';

import {
  formatIranMobileLocal,
  formatJalaliDate,
  formatNumberFa,
  toPersianDigits,
  USER_STATUS_FA,
  type AdminUser,
} from '@ride/shared';
import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, Button, Chip, Input } from '@/components/ui';
import { userStatusAction } from '../communityActions';

export function UserRow({ user: u, roleFa }: { user: AdminUser; roleFa: string }) {
  const [state, action, pending] = useActionState(userStatusAction.bind(null, u.id), {});
  return (
    <li className="card space-y-2 p-4" data-testid="user">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-bold">{u.displayName ?? 'بدون نام'}</span>
        <span dir="ltr">{toPersianDigits(formatIranMobileLocal(u.phoneE164))}</span>
        <span className="text-muted">{roleFa}</span>
        <Chip tone={u.status === 'active' ? 'good' : 'bad'}>{USER_STATUS_FA[u.status]}</Chip>
        <Link href={`/audit?entityId=${u.id}`} className="link ms-auto">
          سابقه
        </Link>
      </p>
      <p className="text-muted">
        از {formatJalaliDate(new Date(u.createdAt))} · {formatNumberFa(u.reviews)} نظر ·{' '}
        {formatNumberFa(u.hazards)} گزارش خطر
      </p>
      {u.statusReason && <p>دلیل: {u.statusReason}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {u.role !== 'superadmin' && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          {u.status === 'active' ? (
            <>
              <Input name="reason" aria-label="دلیل" placeholder="دلیل" className="w-48! flex-1" />
              <Button
                type="submit"
                name="status"
                value="suspended"
                variant="secondary"
                disabled={pending}
              >
                تعلیق
              </Button>
              <Button
                type="submit"
                name="status"
                value="banned"
                variant="danger"
                disabled={pending}
              >
                مسدود کردن
              </Button>
            </>
          ) : (
            <Button
              type="submit"
              name="status"
              value="active"
              variant="secondary"
              disabled={pending}
            >
              فعال کردن
            </Button>
          )}
        </form>
      )}
    </li>
  );
}
