import type { SearchAnswer } from '@ride/shared';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { button, input, Page } from '@/components/ui';
import { getCategories, getPlace } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { forVisitor } from '@/lib/visitor';
import { ExistingClaimForm } from '../forms';
import { getMyBusiness, mayAsk } from '../mine';

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string | string[]; q?: string | string[] }>;
}) {
  const sp = await searchParams;
  const place = typeof sp.place === 'string' ? sp.place : '';
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : '';
  const here = place ? `/business/claim?place=${encodeURIComponent(place)}` : '/business/claim';
  const b = await getMyBusiness(here);
  if (b && !mayAsk(b)) redirect('/business');
  const chosen = place ? await getPlace(place) : null;
  if (place && !chosen) notFound();
  if (!b)
    return (
      <Page title="اول کسب‌وکارت">
        <p>
          برای گرفتن مدیریت {chosen ? `«${chosen.name}»` : 'یک مکان'} اول کسب‌وکارت را ثبت کن، بعد
          مکان را انتخاب کن.
        </p>
        <Link href="/business" className={button.main}>
          ثبت کسب‌وکار
        </Link>
      </Page>
    );
  if (chosen)
    return (
      <Page title={`مدیریت ${chosen.name}`}>
        {chosen.address && <p className="text-dust">{chosen.address}</p>}
        <ExistingClaimForm placeId={chosen.id} />
      </Page>
    );
  return (
    <Page title="مکانت را پیدا کن">
      <form action="/business/claim" role="search" className="flex gap-2">
        <input
          type="search"
          name="q"
          aria-label="نام مکان"
          defaultValue={q}
          required
          maxLength={80}
          className={input}
        />
        <button type="submit" className="min-h-14 rounded-lg bg-go px-5 font-bold text-white">
          بگرد
        </button>
      </form>
      {q && <Found q={q} />}
      <p>
        پیدایش نکردی؟{' '}
        <Link href="/business/new" className="text-go underline">
          مکان تازه اضافه کن
        </Link>
      </p>
    </Page>
  );
}

async function Found({ q }: { q: string }) {
  const res = await fetch(`${API_URL}/search?q=${encodeURIComponent(q)}`, {
    headers: forVisitor(await headers()),
    cache: 'no-store',
  });
  if (!res.ok) return <p role="alert">جست‌وجو نشد. کمی بعد دوباره امتحان کن.</p>;
  const [{ hits }, categories] = await Promise.all([
    res.json() as Promise<SearchAnswer>,
    getCategories(),
  ]);
  const places = hits.flatMap((h) => (h.kind === 'place' ? [h] : []));
  if (!places.length) return <p>مکانی با این نام پیدا نشد.</p>;
  return (
    <ul className="divide-y divide-edge border-y border-edge" data-testid="found-places">
      {places.map((p) => (
        <li key={p.id}>
          <Link href={`/business/claim?place=${p.id}`} className="block py-3 hover:bg-verge">
            <span className="block text-lg font-bold">{p.name}</span>
            <span className="text-dust">
              {categories.find((c) => c.key === p.category)?.nameFa}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
