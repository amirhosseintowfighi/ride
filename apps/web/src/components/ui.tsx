import {
  formatDecimalFa,
  formatNumberFa,
  t,
  type CuratedRouteSummary,
  type Rating,
} from '@ride/shared';
import { icons, type IconName, type IllustrationName } from '@ride/ui';
import { Icon, Illustration } from '@ride/ui/web';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function Page({
  title,
  children,
  wide = false,
  motif = false,
  art,
}: {
  title: string;
  children: ReactNode;
  /** a map beside the text */
  wide?: boolean;
  /** contour lines behind it; not for pages with long text on the ground */
  motif?: boolean;
  art?: IllustrationName;
}) {
  return (
    <div className="relative isolate flex-1">
      {motif && (
        <div aria-hidden className="contour absolute inset-x-0 top-0 -z-10 h-full max-h-[50rem]" />
      )}
      <div
        className={`mx-auto w-full space-y-6 px-4 py-8 sm:py-12 ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}
      >
        {art && <Illustration name={art} className="mx-auto h-40 w-auto" />}
        <h1 className="text-display">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function Section({
  id,
  title,
  children,
  testId,
}: {
  id: string;
  title: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section aria-labelledby={id} className="card space-y-3 p-5" data-testid={testId}>
      <h2 id={id} className="text-h2">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** On a phone the next step stays at hand while one reads; from its own place on it scrolls along. */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-2 z-10 flex gap-2 max-sm:glass max-sm:p-2 sm:static">
      {children}
    </div>
  );
}

/** A form on the contour lines: a frame of glass, the form itself on solid ground. */
export function FormCard({ children }: { children: ReactNode }) {
  return (
    <div className="glass p-2">
      <div className="rounded-[1rem] bg-surface p-4 sm:p-6">{children}</div>
    </div>
  );
}

/** «تبلیغ» / «سپانسری»: the same look everywhere, unlike anything we recommend ourselves. */
export function PaidBadge({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-md border border-ink bg-surface px-2 text-caption text-ink">
      {children}
    </span>
  );
}

export function SponsoredMark({ label }: { label: string }) {
  return (
    <span className="flex items-center gap-2" data-testid="sponsored-mark">
      <PaidBadge>سپانسری</PaidBadge>
      <span className="text-muted">{label}</span>
    </span>
  );
}

/** Beside everything made up, on the test server for phones only (APP_ENV=preview). */
export const PreviewMark = () =>
  process.env.NEXT_PUBLIC_PREVIEW ? (
    <p
      className="w-fit rounded-control border border-warning bg-surface px-3 py-1 text-caption text-ink"
      data-testid="preview-mark"
    >
      {t('preview.mark')}
    </p>
  ) : null;

const NOTE = {
  warning: 'border-warning text-warning',
  info: 'border-info text-info',
  done: 'border-success text-success',
  danger: 'border-danger text-danger',
} as const;
export function Note({
  kind = 'warning',
  role,
  children,
}: {
  kind?: keyof typeof NOTE;
  role?: 'alert' | 'status';
  children: ReactNode;
}) {
  return (
    <div className={`flex gap-3 rounded-control border bg-surface px-4 py-3 ${NOTE[kind]}`}>
      <Icon name={kind === 'danger' ? 'warning' : kind} size={22} className="mt-0.5 shrink-0" />
      <p className="text-ink" role={role}>
        {children}
      </p>
    </div>
  );
}

const TONE = {
  waiting: ['clock', 'text-muted'],
  good: ['done', 'text-success'],
  bad: ['close', 'text-danger'],
  paused: ['pause', 'text-warning'],
  draft: ['edit', 'text-muted'],
  over: ['flag', 'text-muted'],
} as const satisfies Record<string, readonly [IconName, string]>;
export type Tone = keyof typeof TONE;
/** How far something is: a sign, a colour and always the word. */
export function Status({
  tone,
  children,
  testId,
}: {
  tone: Tone;
  children: ReactNode;
  testId?: string;
}) {
  const [icon, colour] = TONE[tone];
  return (
    <span
      data-testid={testId}
      className={`inline-flex w-fit items-center gap-1.5 rounded-sheet border border-current bg-surface px-3 py-0.5 text-caption ${colour}`}
    >
      <Icon name={icon} size={16} />
      {children}
    </span>
  );
}

/** the drawing of a category; one that staff add later may have none */
export const placeIcon = (icon: string | undefined): IconName =>
  icon && icon in icons ? (icon as IconName) : 'pin';

/** A list on solid ground, a line between the rows. */
export function Rows({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <ul className="card divide-y divide-line overflow-hidden" data-testid={testId}>
      {children}
    </ul>
  );
}
export function RowLink({
  href,
  icon,
  title,
  children,
}: {
  href: string;
  icon: IconName;
  title: string;
  /** what stands under the title */
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="ui-press flex min-h-16 items-center gap-4 px-4 py-3 -outline-offset-4 transition-colors hover:bg-bg"
    >
      <Icon name={icon} className="shrink-0 text-accent-text" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{title}</span>
        {children}
      </span>
      <Icon name="next" size={20} className="shrink-0 text-muted" />
    </Link>
  );
}

export function Facts({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <dl
      className={`grid grid-cols-2 gap-4 ${items.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}
    >
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-caption text-muted">{label}</dt>
          <dd className="text-h2">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stars({ n }: { n: number }) {
  const full = Math.round(n);
  return (
    <span
      role="img"
      aria-label={`${formatNumberFa(n)} از ${formatNumberFa(5)}`}
      className="inline-flex text-accent"
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Icon key={i} name="star" size={18} className={i < full ? 'fill-accent' : ''} />
      ))}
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
            <span className="text-muted">نامشخص</span>
          ) : (
            <span
              className="h-2 flex-1 overflow-hidden rounded-full bg-line"
              role="img"
              aria-label={`${formatNumberFa(Math.round(f.sub * 100))} از ${formatNumberFa(100)}`}
            >
              <span
                className="block h-full rounded-full bg-accent"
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

const wide =
  'ui-press flex min-h-14 w-full items-center justify-center gap-2 rounded-control px-6 text-base font-bold transition-opacity hover:opacity-90 active:opacity-80 disabled:bg-line disabled:text-muted disabled:opacity-100';
export const button = {
  main: `${wide} bg-accent text-accent-ink`,
  other: `${wide} border border-control-line bg-surface text-ink`,
  danger: `${wide} bg-danger text-danger-ink`,
  quiet: 'link inline-flex min-h-12 items-center gap-2 px-2 font-medium',
  quietDanger:
    'inline-flex min-h-12 items-center gap-2 px-2 font-medium text-danger underline underline-offset-4',
};
/** 16 px, not `body`: Safari on an iPhone zooms into anything smaller */
export const input =
  'min-h-14 w-full rounded-control border border-control-line bg-surface px-4 text-base text-ink placeholder:text-muted';

export function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="flex items-center gap-2 font-medium text-danger">
      <Icon name="warning" size={20} className="shrink-0" />
      <span>{children}</span>
    </p>
  ) : null;
}
