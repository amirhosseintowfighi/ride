'use client';
import { useEffect } from 'react';

export const countSponsored = (event: 'view' | 'click', ids: string[]) =>
  ids.length > 0 && navigator.sendBeacon('/api/sponsored', JSON.stringify({ event, ids }));

/** view = a sponsored place was in a list of results, click = its page was opened */
export function CountSponsored({ event, ids }: { event: 'view' | 'click'; ids: string[] }) {
  const key = ids.join();
  useEffect(() => {
    countSponsored(event, key ? key.split(',') : []);
  }, [event, key]);
  return null;
}
