import { formatNumberFa } from '@ride/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Pager } from './Pager';

/** Tabs by state, the list, and the pages of a queue. */
export function Queue<S extends string>({
  title,
  path,
  states,
  state,
  n,
  page,
  children,
}: {
  title: string;
  path: string;
  states: Record<S, string>;
  state: S;
  n: number;
  page: { items: unknown[]; total: number; pageSize: number };
  children: ReactNode;
}) {
  const at = (s: string) => `${path}?state=${s}`;
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">{title}</h1>
      <nav className="mb-6 flex gap-4 text-sm" aria-label="وضعیت">
        {(Object.entries(states) as [S, string][]).map(([s, label]) => (
          <Link
            key={s}
            href={at(s)}
            aria-current={s === state ? 'page' : undefined}
            className={s === state ? 'font-bold' : 'text-orange-800 hover:underline'}
          >
            {label}
          </Link>
        ))}
        <span className="ms-auto text-zinc-500">{formatNumberFa(page.total)} مورد</span>
      </nav>
      {page.items.length === 0 ? (
        <p className="text-zinc-500">صف خالی است.</p>
      ) : (
        <ul className="space-y-4">{children}</ul>
      )}
      <Pager href={at(state)} page={n} pageSize={page.pageSize} total={page.total} />
    </main>
  );
}

export type QueueParams = Promise<{ state?: string; page?: string }>;
export async function queueParams<S extends string>(
  sp: QueueParams,
  states: Record<S, string>,
  first = 'pending',
) {
  const { state, page } = await sp;
  return {
    state: (state && Object.hasOwn(states, state) ? state : first) as S,
    n: Math.max(1, Math.floor(Number(page)) || 1),
  };
}
