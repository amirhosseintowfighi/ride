import { DAYS_FA } from './format';

/** Opening hours as a form asks for them: the days that are open, and one pair of times for all. */
export interface SimpleHours {
  /** OSM codes, Saturday first */
  days: string[];
  from: string;
  to: string;
}
/** a Persian week */
export const WEEK = ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'] as const;
export const WEEK_FA = WEEK.map((d) => [d, DAYS_FA[d]!] as const);

/** "Sa-Th 08:00-20:00"; null when nothing is open or a time is missing */
export function writeHours({ days, from, to }: SimpleHours): string | null {
  if (!/^\d\d:\d\d$/.test(from) || !/^\d\d:\d\d$/.test(to)) return null;
  const open = WEEK.map((d) => days.includes(d));
  const parts: string[] = [];
  for (let i = 0; i < 7; i++) {
    if (!open[i]) continue;
    let j = i;
    while (open[j + 1]) j++;
    parts.push(j - i >= 2 ? `${WEEK[i]}-${WEEK[j]}` : WEEK.slice(i, j + 1).join(','));
    i = j;
  }
  return parts.length ? `${parts.join(',')} ${from}-${to}` : null;
}

/** null when the form can't show it (two shifts, holidays, …): then it has to stay as it is */
export function readHours(raw: string): SimpleHours | null {
  const m = /^(?:([A-Za-z,-]+) )?(\d\d:\d\d)-(\d\d:\d\d)$/.exec(raw.trim());
  if (!m) return null;
  const days = new Set<string>();
  for (const part of (m[1] ?? 'Sa-Fr').split(',')) {
    const [a, b = a, extra] = part.split('-').map((d) => WEEK.findIndex((w) => w === d));
    if (a === undefined || b === undefined || a < 0 || b < 0 || extra !== undefined) return null;
    for (let i = a; ; i = (i + 1) % 7) {
      days.add(WEEK[i]!);
      if (i === b) break;
    }
  }
  return { days: WEEK.filter((d) => days.has(d)), from: m[2]!, to: m[3]! };
}
