import type { SearchAnswer } from '@ride/shared';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { CountSponsored } from '@/components/CountSponsored';
import { SearchForm } from '@/components/SearchForm';
import { Page, SponsoredMark } from '@/components/ui';
import { getCategories } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { forVisitor } from '@/lib/visitor';

export const metadata: Metadata = {
  title: 'جست‌وجو',
  robots: { index: false }, // endless addresses with nothing of their own
};

const SETTLEMENT_FA = { city: 'شهر', town: 'شهر کوچک', village: 'روستا', hamlet: 'آبادی' };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80) ?? '';
  return (
    <Page title="جست‌وجو">
      <SearchForm q={q} />
      {q && <Results q={q} />}
    </Page>
  );
}

async function Results({ q }: { q: string }) {
  const res = await fetch(`${API_URL}/search?q=${encodeURIComponent(q)}`, {
    headers: forVisitor(await headers()),
    cache: 'no-store',
  });
  if (res.status === 429) return <p role="alert">پشت سر هم زیاد جست‌وجو کردی. یک دقیقه صبر کن.</p>;
  if (!res.ok) throw new Error(`API ${res.status}: /search`);
  const [{ routes, hits }, categories] = await Promise.all([
    res.json() as Promise<SearchAnswer>,
    getCategories(),
  ]);
  const nameOf = new Map(categories.map((c) => [c.key, c.nameFa]));
  if (!routes.length && !hits.length)
    return (
      <p data-testid="nothing">
        چیزی با نام «<bdi>{q}</bdi>» پیدا نشد. کوتاه‌تر بنویس، یا نام شهر نزدیک را بگرد. نشانی و
        خیابان را هنوز نمی‌شناسیم.
      </p>
    );
  const row = 'block py-3 hover:bg-verge';
  return (
    <ul className="divide-y divide-edge border-y border-edge" data-testid="results">
      <CountSponsored
        event="view"
        ids={hits.flatMap((h) => (h.kind === 'place' && h.sponsored ? [h.id] : []))}
      />
      {routes.map((r) => (
        <li key={r.slug}>
          <Link href={`/routes/${r.slug}`} className={row}>
            <span className="block text-lg font-bold">{r.title}</span>
            <span className="text-dust">مسیر پیشنهادی</span>
          </Link>
        </li>
      ))}
      {hits.map((h) => (
        <li key={h.id} data-testid="hit">
          {h.kind === 'place' ? (
            <Link href={`/places/${h.id}`} className={row}>
              <span className="block text-lg font-bold">{h.name}</span>
              <span className="text-dust">
                {nameOf.get(h.category)}
                {h.verified && '، تأییدشده'}
              </span>
              {h.sponsored && <SponsoredMark label={h.sponsored.label} />}
            </Link>
          ) : (
            <Link href={`/map?at=${h.lat},${h.lon},12`} className={row}>
              <span className="block text-lg font-bold">{h.name}</span>
              <span className="text-dust">{SETTLEMENT_FA[h.settlement]}، روی نقشه</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
