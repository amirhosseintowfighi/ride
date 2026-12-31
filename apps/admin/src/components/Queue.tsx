import { formatNumberFa } from '@ride/shared';
import type { IllustrationName } from '@ride/ui';
import type { ReactNode } from 'react';
import { Pager } from './Pager';
import { Empty, PageHead, Tabs } from './ui';

/** Tabs by state, the list, and the pages of a queue. */
export function Queue<S extends string>({
  title,
  path,
  states,
  state,
  n,
  page,
  children,
  note,
  lead,
  unit = 'مورد',
  empty = 'صف خالی است.',
  art,
  columns = 1,
}: {
  title: string;
  path: string;
  states: Record<S, string>;
  state: S;
  n: number;
  page: { items: unknown[]; total: number; pageSize: number };
  children: ReactNode;
  note?: ReactNode;
  /** between the title and the tabs */
  lead?: ReactNode;
  unit?: string;
  empty?: string;
  art?: IllustrationName;
  columns?: keyof typeof COLUMNS;
}) {
  const at = (s: string) => `${path}?state=${s}`;
  return (
    <main className="space-y-6">
      <PageHead title={title} note={note} />
      {lead}
      <Tabs
        label="وضعیت"
        items={(Object.entries(states) as [S, string][]).map(([s, label]) => ({
          href: at(s),
          label,
          on: s === state,
        }))}
      >
        {formatNumberFa(page.total)} {unit}
      </Tabs>
      {page.items.length === 0 ? (
        <Empty art={art}>{empty}</Empty>
      ) : (
        <ul className={`grid gap-4 ${COLUMNS[columns]}`}>{children}</ul>
      )}
      <Pager href={at(state)} page={n} pageSize={page.pageSize} total={page.total} />
    </main>
  );
}
const COLUMNS = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 lg:grid-cols-2',
  3: 'md:grid-cols-2 xl:grid-cols-3',
};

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
