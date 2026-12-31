import type { IconName, IllustrationName } from '@ride/ui';
import { Icon, Illustration } from '@ride/ui/web';
import Link from 'next/link';
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** 48 px for fingers, 40 px on a desktop */
const HIT = 'min-h-12 lg:min-h-10';
const BUTTON = `ui-press inline-flex ${HIT} shrink-0 items-center justify-center gap-2 rounded-control px-4 font-medium transition-opacity hover:opacity-90 active:opacity-80 disabled:bg-line disabled:text-muted disabled:opacity-100`;
const VARIANT = {
  primary: 'bg-accent text-accent-ink',
  secondary: 'border border-control-line bg-surface text-ink',
  danger: 'bg-danger text-danger-ink',
  /** the small one in a row of a table or under a photo */
  quietDanger: 'px-2! text-danger underline underline-offset-4',
  quiet: 'px-2! text-accent-text underline underline-offset-4',
};
type Variant = keyof typeof VARIANT;

export function Button({
  variant = 'primary',
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...p} className={cx(BUTTON, VARIANT[variant], className)} />;
}

export function LinkButton({
  variant = 'primary',
  className,
  ...p
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...p} className={cx(BUTTON, VARIANT[variant], className)} />;
}

/** 16 px below a desktop: Safari on an iPhone zooms into anything smaller */
const FIELD = `${HIT} w-full rounded-control border border-control-line bg-surface px-3 text-base text-ink placeholder:text-muted disabled:border-line disabled:text-muted lg:text-body`;

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(FIELD, className)} />;
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(FIELD, 'pe-10', className)} />;
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(FIELD, 'py-2', className)} />;
}

export function FileInput({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...p}
      type="file"
      className={cx(
        `${HIT} max-w-full file:me-3 file:min-h-12 file:rounded-control file:border file:border-solid file:border-control-line file:bg-surface file:px-4 file:font-medium file:text-ink lg:file:min-h-10`,
        className,
      )}
    />
  );
}

export function Checkbox({
  children,
  className,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className={cx(`flex ${HIT} w-fit items-center gap-2`, className)}>
      <input {...p} type="checkbox" className="size-5 shrink-0" />
      <span>{children}</span>
    </label>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block font-medium">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-caption text-muted">{hint}</p>}
      {error && (
        <p className="flex items-center gap-1 text-caption text-danger">
          <Icon name="warning" size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

const NOTE = {
  error: ['warning', 'border-danger text-danger'],
  warning: ['warning', 'border-warning text-warning'],
  info: ['info', 'border-info text-info'],
} as const;
export function Note({
  tone = 'info',
  role,
  children,
}: {
  tone?: keyof typeof NOTE;
  role?: 'alert';
  children: ReactNode;
}) {
  const [icon, colour] = NOTE[tone];
  return (
    <div className={cx('flex gap-3 rounded-control border bg-surface px-4 py-2', colour)}>
      <Icon name={icon} size={20} className="mt-0.5 shrink-0" />
      <p role={role} className="min-w-0 text-ink">
        {children}
      </p>
    </div>
  );
}

export function Alert({
  children,
  tone = 'error',
}: {
  children: ReactNode;
  tone?: 'error' | 'info';
}) {
  return (
    <Note tone={tone} role="alert">
      {children}
    </Note>
  );
}

const CHIP = {
  good: ['done', 'bg-success/15', 'text-success'],
  bad: ['close', 'bg-danger/15', 'text-danger'],
  waiting: ['clock', 'bg-warning/15', 'text-warning'],
  paused: ['pause', 'bg-warning/15', 'text-warning'],
  mock: ['info', 'bg-warning/15', 'text-warning'],
  off: ['minus', 'bg-ink/10', 'text-muted'],
  draft: ['edit', 'bg-ink/10', 'text-muted'],
} as const satisfies Record<string, readonly [IconName, string, string]>;
export type Tone = keyof typeof CHIP;
/** Tint, sign and always the word: never the colour alone. */
export function Chip({
  tone,
  children,
  testId,
}: {
  tone: Tone;
  children: ReactNode;
  testId?: string;
}) {
  const [icon, tint, colour] = CHIP[tone];
  return (
    <span
      className={cx(
        'inline-flex w-fit items-center gap-1.5 rounded-sheet px-2.5 py-0.5 text-caption whitespace-nowrap text-ink',
        tint,
      )}
    >
      <Icon name={icon} size={16} className={cx('shrink-0', colour)} />
      <span data-testid={testId}>{children}</span>
    </span>
  );
}

/** Something staff must not overlook in a card. */
export function Warn({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 font-medium text-danger">
      <Icon name="warning" size={20} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function PageHead({
  title,
  ltr,
  note,
  children,
}: {
  title: string;
  ltr?: boolean;
  /** what the page is for, or what to know before working on it */
  note?: ReactNode;
  /** links and buttons beside the title */
  children?: ReactNode;
}) {
  return (
    <header className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-h1" dir={ltr ? 'ltr' : undefined}>
          {title}
        </h1>
        {children}
      </div>
      {note && <div className="max-w-[72ch] space-y-1 text-muted">{note}</div>}
    </header>
  );
}

export function Section({
  title,
  note,
  children,
  testId,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section className="space-y-4" data-testid={testId}>
      <h2 className="text-h2">{title}</h2>
      {note && <p className="max-w-[72ch] text-muted">{note}</p>}
      {children}
    </section>
  );
}

export function Empty({ art, children }: { art?: IllustrationName; children: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-4 py-8 text-center">
      {art && <Illustration name={art} on="surface" className="h-32 w-auto" />}
      <p className="text-muted">{children}</p>
    </div>
  );
}

/** Links that show another part of the same page: the state of a queue, a period, an area. */
export function Tabs({
  label,
  items,
  children,
}: {
  label: string;
  items: { href: string; label: string; on: boolean }[];
  /** how many there are */
  children?: ReactNode;
}) {
  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label={label}>
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.on ? 'page' : undefined}
          className={cx(
            `ui-press inline-flex ${HIT} items-center rounded-sheet border px-4 font-medium transition-colors`,
            i.on
              ? 'border-accent bg-accent text-accent-ink'
              : 'border-control-line bg-surface text-ink hover:border-ink',
          )}
        >
          {i.label}
        </Link>
      ))}
      {children && <span className="ms-auto text-muted">{children}</span>}
    </nav>
  );
}

/** The summary of a `details`; `quiet` for «change» inside a card. */
export function Summary({ quiet, children }: { quiet?: boolean; children: ReactNode }) {
  return (
    <summary
      className={cx(
        `${HIT} flex w-fit items-center gap-2 font-medium [&::-webkit-details-marker]:hidden`,
        quiet && 'text-accent-text',
      )}
    >
      <Icon name={quiet ? 'edit' : 'plus'} size={20} />
      {children}
    </summary>
  );
}
