'use client';

import type { IconName } from '@ride/ui';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

export type MenuLink = readonly [href: string, label: string, icon: IconName];

/** Beside the page on a desktop, a glass bar; on a phone a solid one with a menu. */
export function Menu({
  name,
  groups,
  children,
}: {
  name: string;
  groups: readonly (readonly MenuLink[])[];
  /** who is signed in */
  children: ReactNode;
}) {
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path; // another page closes it
  const here = groups
    .flat()
    .map(([href]) => href)
    .filter((href) => path === href || (href !== '/' && path.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <div
      data-testid="sidebar"
      className="flex flex-col p-2 max-lg:border-b max-lg:border-line max-lg:bg-surface lg:glass lg:h-full lg:p-3"
    >
      <div className="flex items-center justify-between gap-4 px-2 lg:pb-2">
        <span className="text-h2">{name}</span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpenAt(open ? null : path)}
          className="flex min-h-12 items-center gap-2 px-2 font-medium lg:hidden"
        >
          <Icon name={open ? 'close' : 'menu'} />
          فهرست
        </button>
      </div>
      <div
        className={`${open ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col lg:flex lg:overflow-y-auto`}
      >
        <nav aria-label="بخش‌ها" className="divide-y divide-line">
          {groups.map((links) => (
            <ul key={links[0]![0]} className="py-2 first:pt-0">
              {links.map(([href, label, icon]) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={href === here ? 'page' : undefined}
                    className={`ui-press flex min-h-12 items-center gap-3 rounded-control px-3 -outline-offset-4 transition-colors lg:min-h-10 ${href === here ? 'bg-accent font-medium text-accent-ink' : 'hover:bg-line'}`}
                  >
                    <Icon name={icon} size={20} className="shrink-0" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>
        <div className="mt-auto border-t border-line px-3 pt-2">{children}</div>
      </div>
    </div>
  );
}
