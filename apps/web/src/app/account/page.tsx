import {
  durationFa,
  formatDecimalFa,
  kmFa,
  toPersianDigits,
  type Me,
  type TripSummary,
} from '@ride/shared';
import Link from 'next/link';
import { button, Page } from '@/components/ui';
import { API_PUBLIC_URL } from '@/lib/config';
import { session } from '@/lib/session';
import { logoutAction } from './actions';

export default async function AccountPage() {
  const me = await session.apiForRender<Me>('/me', '/account');
  const trips = await session.apiForRender<TripSummary[]>('/trips', '/account');
  return (
    <Page title="حساب من">
      <p data-testid="account-phone">
        {me.displayName && `${me.displayName}، `}
        <bdi dir="ltr">{toPersianDigits(me.phoneE164.replace('+98', '0'))}</bdi>
      </p>
      <section aria-labelledby="trips" className="space-y-3">
        <h2 id="trips" className="text-xl font-bold">
          سفرهای من
        </h2>
        {trips.length === 0 && <p>هنوز سفری ذخیره نکرده‌ای.</p>}
        <ul className="divide-y divide-edge">
          {trips.map((t) => (
            <li key={t.id}>
              <Link href={`/account/trips/${t.id}`} className="block py-3 hover:bg-verge">
                <span className="block text-lg font-bold">{t.title}</span>
                <span className="text-dust">
                  {kmFa(t.distanceM)}، {durationFa(t.durationS)}، سختی{' '}
                  {formatDecimalFa(t.difficulty)}
                  {t.shareSlug && '، پیوند دارد'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/plan" className={button.main}>
          سفر تازه
        </Link>
        <p className="text-dust">
          همین سفرها در برنامه‌ی گوشی هم هست. آنجا یک بار بازشان کن تا بدون اینترنت هم کار کنند.
        </p>
      </section>
      <p>
        <Link href="/business" className="text-go underline">
          کسب‌وکار من
        </Link>
      </p>
      <div className="flex justify-between border-t border-edge pt-4">
        <form action={logoutAction}>
          <button type="submit" className={button.quiet}>
            خروج
          </button>
        </form>
        <a
          href={`${API_PUBLIC_URL}/account/delete`}
          className="flex min-h-12 items-center px-2 text-red-700 underline"
        >
          حذف حساب
        </a>
      </div>
    </Page>
  );
}
