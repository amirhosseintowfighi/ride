'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const PAGES: Record<string, string> = { '/': 'home', '/map': 'map' };

/** The first page is always dark (D-065). It and the map have the bar floating over them. */
export function Body({ children }: { children: ReactNode }) {
  const page = PAGES[usePathname()];
  return (
    <body
      data-page={page}
      data-theme={page === 'home' ? 'dark' : undefined}
      className="group/body relative flex min-h-dvh flex-col"
    >
      {children}
    </body>
  );
}
