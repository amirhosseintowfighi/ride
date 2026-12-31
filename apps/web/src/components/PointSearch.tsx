'use client';
import { useEffect, useState } from 'react';
import type { FoundPoint } from '@/app/api/points/route';
import type { DraftPoint } from '@/app/plan/draft';
import { input, PaidBadge } from './ui';

export function PointSearch({ label, onPick }: { label: string; onPick: (p: DraftPoint) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; points: FoundPoint[] | null } | null>(null);
  const query = q.trim();
  useEffect(() => {
    if (query.length < 2) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/points?q=${encodeURIComponent(query)}`, {
          signal: stop.signal,
        });
        setFound({ q: query, points: res.ok ? ((await res.json()) as FoundPoint[]) : null });
      } catch {
        if (!stop.signal.aborted) setFound({ q: query, points: null });
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);
  const answer = query.length >= 2 && found?.q === query ? found : null;
  return (
    <div>
      <label className="block space-y-1">
        <span className="font-medium">{label}</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={80}
          placeholder="نام شهر، روستا یا مکان"
          className={input}
        />
      </label>
      <div role="status">
        {answer && !answer.points && <p className="py-2">جست‌وجو نشد. دوباره امتحان کن.</p>}
        {answer?.points?.length === 0 && (
          <p className="py-2">پیدا نشد. می‌توانی نقطه را روی نقشه بزنی.</p>
        )}
      </div>
      {!!answer?.points?.length && (
        <ul
          data-testid="found"
          className="mt-2 divide-y divide-line overflow-hidden rounded-control border border-control-line"
        >
          {answer.points.map((p, i) => (
            <li key={i}>
              <button
                type="button"
                className="flex min-h-14 w-full flex-wrap items-center gap-x-3 px-4 py-2 text-start -outline-offset-4 hover:bg-bg"
                onClick={() => {
                  onPick({ name: p.name, lat: p.lat, lon: p.lon });
                  setQ('');
                }}
              >
                <span className="font-bold">{p.name}</span>
                {p.sponsored && <PaidBadge>سپانسری</PaidBadge>}
                <span className="text-muted">{p.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
