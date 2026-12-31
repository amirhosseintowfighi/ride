import type { Me } from '@ride/shared';
import { t, toPersianDigits } from '@ride/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ROLE_FA } from '@/lib/roles';
import { apiForRender, canReviewBusiness, isStaff, isSuperadmin } from '@/lib/session';
import { logoutAction } from './actions';

const LINKS = [
  ['/', 'وضعیت سرویس'],
  ['/analytics', 'آمار'],
  ['/catalog', 'کاتالوگ موتورسیکلت'],
  ['/places', 'مکان‌ها'],
  ['/routes', 'مسیرها'],
  ['/ads', 'تبلیغ‌ها'],
  ['/moderation', 'بررسی عکس‌ها'],
  ['/moderation/reviews', 'بررسی نظرها'],
  ['/moderation/hazards', 'خطرها'],
  ['/moderation/replies', 'پاسخ صاحب مکان‌ها'],
] as const;
const BUSINESS_LINKS = [
  ['/businesses', 'کسب‌وکارها'],
  ['/claims', 'درخواست‌های مکان'],
  ['/campaigns', 'کمپین‌ها'],
  ['/sponsorship', 'بسته‌ها و سقف‌ها'],
] as const;
const SUPERADMIN_LINKS = [
  ['/users', 'کاربران'],
  ['/audit', 'سابقه‌ی کارها'],
] as const;

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const me = await apiForRender<Me>('/me', '/');
  if (!isStaff(me)) redirect('/login');

  return (
    // the panel is light until D5, and so are its maps
    <div className="min-h-screen" data-theme="light">
      <header className="border-b border-zinc-200 bg-white">
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-6 py-3">
          <span className="font-bold">{t('app.name')}</span>
          {[
            ...LINKS,
            ...(canReviewBusiness(me) ? BUSINESS_LINKS : []),
            ...(isSuperadmin(me) ? SUPERADMIN_LINKS : []),
          ].map(([href, label]) => (
            <Link key={href} href={href} className="text-sm hover:underline">
              {label}
            </Link>
          ))}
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
