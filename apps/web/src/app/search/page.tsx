import { SETTLEMENT_FA, type SearchAnswer } from '@ride/shared';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { CountSponsored } from '@/components/CountSponsored';
import { SearchForm } from '@/components/SearchForm';
import { Page, placeIcon, RowLink, Rows, SponsoredMark } from '@/components/ui';
import { getCategories } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { forVisitor } from '@/lib/visitor';

export const metadata: Metadata = {
  title: 'جست‌وجو',
  robots: { index: false }, // endless addresses with nothing of their own
};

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
  const of = new Map(categories.map((c) => [c.key, c]));
  if (!routes.length && !hits.length)
    return (
      <p data-testid="nothing">
        چیزی با نام «<bdi>{q}</bdi>» پیدا نشد. کوتاه‌تر بنویس، یا نام شهر نزدیک را بگرد. نشانی و
        خیابان را هنوز نمی‌شناسیم.
      </p>
    );
  return (
    <Rows testId="results">
      <CountSponsored
        event="view"
        ids={hits.flatMap((h) => (h.kind === 'place' && h.sponsored ? [h.id] : []))}
      />
      {routes.map((r) => (
        <li key={r.slug}>
          <RowLink href={`/routes/${r.slug}`} icon="route" title={r.title}>
            <span className="text-muted">مسیر پیشنهادی</span>
          </RowLink>
        </li>
      ))}
      {hits.map((h) => (
        <li key={h.id} data-testid="hit">
          {h.kind === 'place' ? (
            <RowLink
              href={`/places/${h.id}`}
              icon={placeIcon(of.get(h.category)?.icon)}
              title={h.name}
            >
              <span className="text-muted">
                {of.get(h.category)?.nameFa}
                {h.verified && '، تأییدشده'}
              </span>
              {h.sponsored && <SponsoredMark label={h.sponsored.label} />}
            </RowLink>
          ) : (
            <RowLink href={`/map?at=${h.lat},${h.lon},12`} icon="pin" title={h.name}>
              <span className="text-muted">{SETTLEMENT_FA[h.settlement]}، روی نقشه</span>
            </RowLink>
          )}
        </li>
      ))}
    </Rows>
  );
}
