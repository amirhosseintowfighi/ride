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
import { Alert, Button, Input } from '@/components/ui';
import { userStatusAction } from '../communityActions';

export function UserRow({ user: u, roleFa }: { user: AdminUser; roleFa: string }) {
  const [state, action, pending] = useActionState(userStatusAction.bind(null, u.id), {});
  return (
    <li
      className="space-y-2 rounded-md border border-zinc-200 bg-white p-3 text-sm"
      data-testid="user"
    >
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-semibold">{u.displayName ?? 'بدون نام'}</span>
        <span dir="ltr">{toPersianDigits(formatIranMobileLocal(u.phoneE164))}</span>
        <span className="text-zinc-500">{roleFa}</span>
        <span className={u.status === 'active' ? 'text-emerald-700' : 'font-semibold text-red-700'}>
          {USER_STATUS_FA[u.status]}
        </span>
        <Link href={`/audit?entityId=${u.id}`} className="ms-auto text-orange-800 hover:underline">
          سابقه
        </Link>
      </p>
      <p className="text-zinc-500">
        از {formatJalaliDate(new Date(u.createdAt))} · {formatNumberFa(u.reviews)} نظر ·{' '}
        {formatNumberFa(u.hazards)} گزارش خطر
      </p>
      {u.statusReason && <p>دلیل: {u.statusReason}</p>}
      {state.error && <Alert>{state.error}</Alert>}
      {u.role !== 'superadmin' && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          {u.status === 'active' ? (
            <>
              <Input name="reason" aria-label="دلیل" placeholder="دلیل" className="w-48 flex-1" />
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
