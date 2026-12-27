'use client';
import { useEffect, type ReactNode } from 'react';

type Event = 'open' | 'call' | 'direction';
const count = (id: string, event: Event) =>
  navigator.sendBeacon(`/api/places/${id}/events`, JSON.stringify({ event }));

/** for the numbers of the owner; the server writes down a total per day and nothing about who */
export function CountOpened({ id }: { id: string }) {
  useEffect(() => void count(id, 'open'), [id]);
  return null;
}

export function CountedLink({
  id,
  event,
  href,
  className,
  children,
}: {
  /** null: nobody looks after this place, so nothing is counted */
  id: string | null;
  event: Event;
  href: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <a href={href} className={className} onClick={() => void (id && count(id, event))}>
      {children}
    </a>
  );
}
