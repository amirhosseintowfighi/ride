import {
  contrast,
  icons,
  illustrations,
  themes,
  type IconName,
  type IllustrationName,
  type Theme,
  type TypeName,
} from '@ride/ui';
import { Contour, Icon, Illustration, RouteStrip } from '@ride/ui/web';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

const COLOURS: (keyof Theme)[] = [
  'ink',
  'muted',
  'accent',
  'accentText',
  'success',
  'warning',
  'danger',
  'info',
];
const SAMPLE = 'جاده‌ی چالوس، ۱۲۳ کیلومتر';
const TYPE = {
  display: 'text-display',
  h1: 'text-h1',
  h2: 'text-h2',
  body: 'text-body',
  caption: 'text-caption',
  rideHuge: 'text-ride-huge',
  rideTitle: 'text-ride-title',
  rideBody: 'text-ride-body',
} satisfies Record<TypeName, string>;
/** made up, as the label says: the gallery needs no API */
const LINE = Array.from({ length: 60 }, (_, i): [number, number] => [
  51.4 - i / 90,
  36.1 + i / 200 + Math.sin(i / 3) / 60,
]);
const HEIGHTS = LINE.map((_, i) => 1300 + 1400 * Math.sin((i / 59) * Math.PI) ** 2);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-4">
    <h2 className="text-h2">{title}</h2>
    {children}
  </section>
);
const Chip = ({ icon, on, children }: { icon: IconName; on?: boolean; children: ReactNode }) => (
  <span
    className={`inline-flex min-h-12 items-center gap-2 rounded-sheet border px-4 text-caption ${
      on ? 'border-accent bg-accent text-accent-ink' : 'border-control-line'
    }`}
  >
    <Icon name={icon} size={20} />
    {children}
  </span>
);

/** Every part of the design (docs/design/DESIGN.md) on one page, for development. ?theme=dark|light|ride */
export default async function Gallery({
  searchParams,
}: {
  searchParams: Promise<{ theme?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { theme } = await searchParams;
  const fixed = theme && theme in themes ? (theme as keyof typeof themes) : undefined;
  return (
    <main
      data-theme={fixed}
      data-testid="gallery"
      className="min-h-screen bg-bg font-sans text-body text-ink"
    >
      <div className="mx-auto max-w-5xl space-y-12 px-4 py-12">
        <h1 className="text-display">اجزای طراحی رکاب</h1>

        <Section title="شیشه">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="relative flex min-h-80 items-end overflow-hidden rounded-card bg-surface p-3 shadow-card">
              <Contour className="absolute inset-0 size-full" opacity={0.06} />
              <Illustration name="ride" on="surface" className="absolute inset-0 size-full" />
              <div className="glass relative w-full space-y-3 p-4" data-testid="glass">
                <p className="text-h2">{SAMPLE}</p>
                <div className="flex flex-wrap gap-2">
                  <Chip icon="fuel" on>
                    پمپ‌بنزین
                  </Chip>
                  <Chip icon="wrench">تعمیرگاه</Chip>
                </div>
              </div>
            </div>
            <div className="relative min-h-80 overflow-hidden rounded-card bg-surface p-3 shadow-card">
              <Illustration name="plan" on="surface" className="absolute inset-0 size-full" />
              <div
                className="glass-map relative flex min-h-12 items-center gap-3 px-4"
                data-testid="glass-map"
              >
                <Icon name="search" />
                جست‌وجوی جا یا نشانی
              </div>
            </div>
          </div>
        </Section>

        <Section title="رنگ‌ها و کنتراست روی کارت">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COLOURS.map((c) => (
              <li key={c} className="rounded-control border border-line bg-surface p-3" dir="ltr">
                <span
                  className="mb-2 block h-10 rounded-control"
                  style={{ background: `var(--ui-${c.replace('T', '-t')})` }}
                />
                {c}
                <span className="block text-caption text-muted">
                  {(['dark', 'light'] as const)
                    .map((n) => `${n} ${contrast(themes[n][c], themes[n].surface).toFixed(1)}`)
                    .join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="نوشته‌ها">
          {Object.entries(TYPE).map(([name, className]) => (
            <p key={name} className={className}>
              {name === 'rideHuge' ? '۸۷' : SAMPLE}
            </p>
          ))}
        </Section>

        <Section title="نمادها">
          <ul className="grid grid-cols-4 gap-4 sm:grid-cols-8">
            {(Object.keys(icons) as IconName[]).map((n) => (
              <li
                key={n}
                className="flex flex-col items-center gap-1 text-caption"
                data-testid="icon"
              >
                <Icon name={n} size={28} />
                <span className="text-muted" dir="ltr">
                  {n}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="نوار مسیر (داده‌ی نمایشی)">
          <div className="max-w-md rounded-card bg-surface p-4 shadow-card">
            <RouteStrip line={LINE} heights={HEIGHTS} label="مسیر و ارتفاع نمایشی" />
          </div>
        </Section>

        <Section title="تصویرها">
          <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3">
            {(Object.keys(illustrations) as IllustrationName[]).map((n) => (
              <li key={n} data-testid="illustration">
                <Illustration name={n} />
                <span className="text-caption text-muted" dir="ltr">
                  {n}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </main>
  );
}
