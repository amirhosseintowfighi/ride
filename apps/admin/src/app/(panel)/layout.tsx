import type { Me } from '@ride/shared';
import { t, toPersianDigits } from '@ride/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { apiForRender, isStaff } from '@/lib/session';
import { logoutAction } from './actions';

const ROLE_FA: Record<string, string> = {
  superadmin: 'مدیر کل',
  editor: 'ویراستار',
  moderator: 'ناظر',
  rider: 'موتورسوار',
};

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const me = await apiForRender<Me>('/me', '/');
  if (!isStaff(me)) redirect('/login');

  return (
    <div className="min-h-screen">
      <header className="border-b border-zinc-200 bg-white">
        <nav className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
          <span className="font-bold">{t('app.name')}</span>
          <Link href="/" className="text-sm hover:underline">
            وضعیت سرویس
          </Link>
          <Link href="/catalog" className="text-sm hover:underline">
            کاتالوگ موتورسیکلت
          </Link>
          <Link href="/places" className="text-sm hover:underline">
            مکان‌ها
          </Link>
          <Link href="/routes" className="text-sm hover:underline">
            مسیرها
          </Link>
          <Link href="/moderation" className="text-sm hover:underline">
            بررسی عکس‌ها
          </Link>
          <Link href="/moderation/reviews" className="text-sm hover:underline">
            بررسی نظرها
          </Link>
          <span className="ms-auto text-sm text-zinc-500" data-testid="whoami">
            {me.displayName ?? (
              <span dir="ltr">{toPersianDigits(`0${me.phoneE164.slice(3)}`)}</span>
            )}{' '}
            · {ROLE_FA[me.role]}
          </span>
          <form action={logoutAction}>
            <button type="submit" className="text-sm text-zinc-600 underline">
              خروج
            </button>
          </form>
        </nav>
      </header>
      <div className="mx-auto max-w-5xl p-6">{children}</div>
    </div>
  );
}
