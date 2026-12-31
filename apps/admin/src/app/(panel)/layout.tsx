import type { Me } from '@ride/shared';
import { t, toPersianDigits } from '@ride/shared';
import { Contour, Icon } from '@ride/ui/web';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Menu, type MenuLink } from '@/components/Menu';
import { ROLE_FA } from '@/lib/roles';
import { apiForRender, canReviewBusiness, isStaff, isSuperadmin } from '@/lib/session';
import { logoutAction } from './actions';

const LINKS = [
  ['/', 'وضعیت سرویس', 'done'],
  ['/analytics', 'آمار', 'chart'],
  ['/catalog', 'کاتالوگ موتورسیکلت', 'motorcycle'],
  ['/places', 'مکان‌ها', 'pin'],
  ['/routes', 'مسیرها', 'route'],
  ['/ads', 'تبلیغ‌ها', 'sound'],
  ['/moderation', 'بررسی عکس‌ها', 'camera'],
  ['/moderation/reviews', 'بررسی نظرها', 'star'],
  ['/moderation/hazards', 'خطرها', 'warning'],
  ['/moderation/replies', 'پاسخ صاحب مکان‌ها', 'edit'],
] as const satisfies readonly MenuLink[];
const BUSINESS_LINKS = [
  ['/businesses', 'کسب‌وکارها', 'store'],
  ['/claims', 'درخواست‌های مکان', 'flag'],
  ['/campaigns', 'کمپین‌ها', 'calendar'],
  ['/sponsorship', 'بسته‌ها و سقف‌ها', 'shield'],
] as const satisfies readonly MenuLink[];
const SUPERADMIN_LINKS = [
  ['/users', 'کاربران', 'user'],
  ['/audit', 'سابقه‌ی کارها', 'clock'],
] as const satisfies readonly MenuLink[];

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const me = await apiForRender<Me>('/me', '/');
  if (!isStaff(me)) redirect('/login');

  return (
    <div className="lg:grid lg:grid-cols-[17rem_1fr]">
      <header className="z-20 lg:sticky lg:top-0 lg:isolate lg:h-screen lg:p-3">
        <Contour className="absolute inset-0 -z-10 size-full max-lg:hidden" opacity={0.06} />
        <Menu
          name={t('app.name')}
          groups={[
            LINKS,
            ...(canReviewBusiness(me) ? [BUSINESS_LINKS] : []),
            ...(isSuperadmin(me) ? [SUPERADMIN_LINKS] : []),
          ]}
        >
          <span data-testid="whoami">
            {me.displayName ?? (
              <span dir="ltr">{toPersianDigits(`0${me.phoneE164.slice(3)}`)}</span>
            )}{' '}
            · {ROLE_FA[me.role]}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex min-h-12 items-center gap-2 font-medium lg:min-h-10"
            >
              <Icon name="logout" size={20} />
              خروج
            </button>
          </form>
        </Menu>
      </header>
      <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 lg:p-8">{children}</div>
    </div>
  );
}
