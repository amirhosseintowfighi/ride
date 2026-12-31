import {
  durationFa,
  formatDecimalFa,
  kmFa,
  toPersianDigits,
  type Me,
  type TripSummary,
} from '@ride/shared';
import { Icon, Illustration } from '@ride/ui/web';
import Link from 'next/link';
import { button, Page, RowLink, Rows } from '@/components/ui';
import { API_PUBLIC_URL } from '@/lib/config';
import { session } from '@/lib/session';
import { logoutAction } from './actions';

export default async function AccountPage() {
  const me = await session.apiForRender<Me>('/me', '/account');
  const trips = await session.apiForRender<TripSummary[]>('/trips', '/account');
  return (
    <Page title="حساب من" motif>
      <p data-testid="account-phone">
        {me.displayName && `${me.displayName}، `}
        <bdi dir="ltr">{toPersianDigits(me.phoneE164.replace('+98', '0'))}</bdi>
      </p>
      <section aria-labelledby="trips" className="space-y-3">
        <h2 id="trips" className="text-h2">
          سفرهای من
        </h2>
        {trips.length === 0 && (
          <div className="card space-y-3 p-6 text-center">
            <Illustration name="noTrips" on="surface" className="mx-auto h-36 w-auto" />
            <p>هنوز سفری ذخیره نکرده‌ای.</p>
          </div>
        )}
        {trips.length > 0 && (
          <Rows>
            {trips.map((t) => (
              <li key={t.id}>
                <RowLink href={`/account/trips/${t.id}`} icon="route" title={t.title}>
                  <span className="text-muted">
                    {kmFa(t.distanceM)}، {durationFa(t.durationS)}، سختی{' '}
                    {formatDecimalFa(t.difficulty)}
                    {t.shareSlug && '، پیوند دارد'}
                  </span>
                </RowLink>
              </li>
            ))}
          </Rows>
        )}
        <Link href="/plan" className={button.main}>
          سفر تازه
        </Link>
        <p className="text-muted">
          همین سفرها در برنامه‌ی گوشی هم هست. آنجا یک بار بازشان کن تا بدون اینترنت هم کار کنند.
        </p>
      </section>
      <div className="card overflow-hidden">
        <RowLink href="/business" icon="store" title="کسب‌وکار من" />
      </div>
      <div className="flex justify-between">
        <form action={logoutAction}>
          <button type="submit" className={button.quiet}>
            <Icon name="logout" size={20} />
            خروج
          </button>
        </form>
        <a href={`${API_PUBLIC_URL}/account/delete`} className={button.quietDanger}>
          حذف حساب
        </a>
      </div>
    </Page>
  );
}
