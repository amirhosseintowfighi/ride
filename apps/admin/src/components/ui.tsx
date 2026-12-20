/** Minimal shadcn-style primitives (hand-written; the shadcn CLI needs network access we don't rely on). */
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Button({
  variant = 'primary',
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex h-10 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors disabled:opacity-50',
        variant === 'primary' && 'bg-orange-700 text-white hover:bg-orange-800',
        variant === 'secondary' && 'border border-zinc-300 bg-white hover:bg-zinc-100',
        variant === 'danger' && 'bg-red-700 text-white hover:bg-red-800',
        className,
      )}
    />
  );
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...p}
      className={cx(
        'h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-orange-700 focus:ring-2 focus:ring-orange-200',
        className,
      )}
    />
  );
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={cx(
        'h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm',
        className,
      )}
    />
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
      <label htmlFor={htmlFor} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && <p className="text-xs text-red-700">{error}</p>}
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
    <p
      role="alert"
      className={cx(
        'rounded-md p-3 text-sm',
        tone === 'error' ? 'bg-red-50 text-red-800' : 'bg-zinc-100 text-zinc-700',
      )}
    >
      {children}
    </p>
  );
}
