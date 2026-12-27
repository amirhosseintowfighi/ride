import { formatJalaliDate, type BusinessReviews, type Place, type PlaceStats } from '@ride/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Page, Stars } from '@/components/ui';
import { getBasemaps, getCategories } from '@/lib/api';
import { session } from '@/lib/session';
import { PlaceForm, ReplyForm } from '../../forms';
import { getMyBusiness } from '../../mine';
import { Stats } from './Stats';

export default async function MyPlacePage({ params }: { params: Promise<{ id: string }> }) {
  const id = encodeURIComponent((await params).id);
  const here = `/business/places/${id}`;
  const b = await getMyBusiness(here);
  if (b?.status !== 'approved') redirect('/business');
  if (!b.places.some((p) => p.id === id)) notFound();
  const [place, reviews, stats, categories, basemaps] = await Promise.all([
    // not the copy of the public page, which may be five minutes old
    session.apiForRender<Place>(`/places/${id}`, here),
    session.apiForRender<BusinessReviews>(`/business/places/${id}/reviews`, here),
    session.apiForRender<PlaceStats>(`/business/places/${id}/stats`, here),
    getCategories(),
    getBasemaps(),
  ]);
  const open = b.claims.some((c) => c.status === 'pending' && c.placeId === id);
  return (
    <Page title={place.name}>
      <p>
        <Link href={`/places/${id}`} prefetch={false} className="text-go underline">
          صفحه‌ای که همه می‌بینند
        </Link>
      </p>
      <Stats stats={stats} />
      <p>
        <Link href={`/business/sponsorship/new?place=${id}`} className="text-go underline">
          خرید نشان سپانسری
        </Link>
      </p>
      <section aria-labelledby="reviews" className="space-y-3">
        <h2 id="reviews" className="text-xl font-bold">
          نظرها
        </h2>
        <p className="text-dust">
          برای هر نظر یک جواب می‌توانی بنویسی. جواب بعد از بررسی، با برچسب «پاسخ صاحب مکان» دیده
          می‌شود. نظر و امتیاز عوض یا حذف نمی‌شود.
        </p>
        {reviews.length === 0 && <p>هنوز نظری نیست.</p>}
        <ul className="divide-y divide-edge">
          {reviews.map((r) => (
            <li key={r.id} className="space-y-2 py-4" data-testid="my-review">
              <p className="flex flex-wrap items-center gap-x-3">
                <Stars n={r.stars} />
                <bdi className="font-bold">{r.author ?? 'موتورسوار'}</bdi>
                <span className="text-sm text-dust">{formatJalaliDate(new Date(r.createdAt))}</span>
              </p>
              {r.text && <p className="whitespace-pre-line">{r.text}</p>}
              <ReplyForm placeId={id} review={r} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="edit" className="space-y-3 border-t border-edge pt-4">
        <h2 id="edit" className="text-xl font-bold">
          مشخصات و عکس
        </h2>
        {open ? (
          <p>
            یک تغییر منتظر بررسی است.{' '}
            <Link href="/business" className="text-go underline">
              درخواست‌ها
            </Link>
          </p>
        ) : (
          <>
            <p className="text-dust">
              تغییرها بعد از بررسی دیده می‌شوند. عکس مکان را در قدم بعد اضافه می‌کنی.
            </p>
            <PlaceForm now={place} categories={categories} basemaps={basemaps} />
          </>
        )}
      </section>
    </Page>
  );
}
