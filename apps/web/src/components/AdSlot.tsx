'use client';
import type { Ad } from '@ride/shared';
import { useEffect, useRef, useState } from 'react';
import { PaidBadge, PreviewMark } from './ui';

const LOOK_MS = 1000;

/** One labelled text ad, the last thing on the page. It takes no room until there is one. */
export function AdSlot({ slot }: { slot: 'route_detail' | 'place_detail' }) {
  const [ad, setAd] = useState<Ad | null>(null);
  const box = useRef<HTMLAnchorElement>(null);
  const url = `/api/ads/${slot}`;

  useEffect(() => {
    const stop = new AbortController();
    fetch(url, { signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Ad | null>) : null))
      .then(setAd)
      .catch(() => {});
    return () => stop.abort();
  }, [url]);

  const id = ad?.id;
  const tell = (event: 'view' | 'click') =>
    navigator.sendBeacon(url, JSON.stringify({ id, event }));
  // an ad below the fold has not been seen
  useEffect(() => {
    if (!id || !box.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (!e?.isIntersecting) return;
        timer = setTimeout(() => {
          seen.disconnect();
          navigator.sendBeacon(url, JSON.stringify({ id, event: 'view' }));
        }, LOOK_MS);
      },
      { threshold: 0.5 },
    );
    seen.observe(box.current);
    return () => {
      clearTimeout(timer);
      seen.disconnect();
    };
  }, [id, url]);

  if (!ad) return null;
  return (
    <a
      ref={box}
      href={ad.url}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer"
      onClick={() => tell('click')}
      data-testid="ad"
      aria-label={`تبلیغ از ${ad.advertiser}: ${ad.title}. در صفحه‌ی تازه باز می‌شود.`}
      className="block rounded-card border border-line bg-surface p-4"
    >
      <span className="flex items-center gap-2 text-muted">
        <PaidBadge>تبلیغ</PaidBadge> {ad.advertiser}
      </span>
      {ad.sample && <PreviewMark />}
      <span className="mt-1 block text-base font-bold">{ad.title}</span>
      {ad.body && <span className="block">{ad.body}</span>}
    </a>
  );
}
