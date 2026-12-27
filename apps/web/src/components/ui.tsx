import {
  formatDecimalFa,
  formatNumberFa,
  type CuratedRouteSummary,
  type Rating,
} from '@ride/shared';
import type { ReactNode } from 'react';

export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      {children}
    </div>
  );
}

/** «تبلیغ» / «سپانسری»: the same look everywhere, unlike anything we recommend ourselves. */
export function PaidBadge({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-md border border-asphalt bg-white px-2 text-sm text-asphalt">
      {children}
    </span>
  );
}

export function SponsoredMark({ label }: { label: string }) {
  return (
    <span className="flex items-center gap-2" data-testid="sponsored-mark">
      <PaidBadge>سپانسری</PaidBadge>
      <span className="text-dust">{label}</span>
    </span>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border-s-8 border-line bg-amber-50 px-4 py-2">{children}</p>;
}

export function Facts({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-dust">{label}</dt>
          <dd className="text-xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stars({ n }: { n: number }) {
  return (
    <span
      role="img"
      aria-label={`${formatNumberFa(n)} از ${formatNumberFa(5)}`}
      className="text-go"
    >
      {'★'.repeat(Math.round(n))}
      <span className="text-edge">{'★'.repeat(5 - Math.round(n))}</span>
    </span>
  );
}

export const difficultyOf = (
  r: Pick<CuratedRouteSummary, 'difficultyOverride' | 'difficultyAuto'>,
) => r.difficultyOverride ?? r.difficultyAuto;
export const outOfTen = (d: number | null) =>
  d === null ? '—' : `${formatDecimalFa(d)} از ${formatNumberFa(10)}`;

export function DifficultyFactors({
  factors,
}: {
  factors: readonly { key: string; name: string; sub: number | null }[];
}) {
  return (
    <ul className="space-y-1">
      {factors.map((f) => (
        <li key={f.key} className="flex items-center gap-3">
          <span className="w-32 shrink-0">{f.name}</span>
          {f.sub === null ? (
            <span className="text-dust">نامشخص</span>
          ) : (
            <span
              className="h-3 flex-1 overflow-hidden rounded-full bg-verge"
              role="img"
              aria-label={`${formatNumberFa(Math.round(f.sub * 100))} از ${formatNumberFa(100)}`}
            >
              <span
                className="block h-full rounded-full bg-sign"
                style={{ width: `${Math.round(f.sub * 100)}%` }}
              />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** For search engines: only facts that are on the page. */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
export const ratingLd = (r: Rating) =>
  r && {
    aggregateRating: { '@type': 'AggregateRating', ratingValue: r.avg, reviewCount: r.count },
  };

export const button = {
  main: 'flex min-h-14 w-full items-center justify-center rounded-lg bg-go px-6 text-lg font-bold text-white disabled:bg-edge disabled:text-dust',
  other:
    'flex min-h-14 w-full items-center justify-center rounded-lg border-2 border-sign px-6 text-lg font-bold text-sign',
  quiet: 'min-h-12 px-2 font-medium text-go underline',
};
export const input =
  'min-h-14 w-full rounded-lg border-2 border-edge bg-white px-4 text-lg text-asphalt placeholder:text-dust';

export function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="font-bold text-red-700">
      {children}
    </p>
  ) : null;
}
