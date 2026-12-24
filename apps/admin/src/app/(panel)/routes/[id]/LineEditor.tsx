'use client';

import { formatNumberFa, toPersianDigits, type AdminRoute } from '@ride/shared';
import dynamic from 'next/dynamic';
import { useState, useTransition } from 'react';
import { Alert, Button } from '@/components/ui';
import { saveLineAction, type RouteFormState } from '../actions';
import { FACTOR_FA } from '../fields';
import { gpxLine, type Line } from './gpx';
import type { Basemap, MapMode } from './RouteMap';

const RouteMap = dynamic(() => import('./RouteMap').then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <div className="h-[28rem] rounded-md bg-zinc-100" />,
});

const fa = (n: number) => toPersianDigits(String(n).replace('.', '٫'));

export function LineEditor({
  route,
  basemaps,
  readOnly,
}: {
  route: AdminRoute;
  basemaps: Basemap[];
  readOnly: boolean;
}) {
  /** the line that is not saved yet; it outlives a save of the title or the photos */
  const [unsaved, setUnsaved] = useState<Line | null>(null);
  const line = unsaved ?? route.line;
  const [mode, setMode] = useState<MapMode>('view');
  const [state, setState] = useState<RouteFormState>({});
  const [saving, startSaving] = useTransition();
  const changed = unsaved !== null;

  const change = (next: Line) => {
    setUnsaved(next);
    setState({});
  };
  const save = async () => {
    const r = await saveLineAction(route.id, line);
    startSaving(() => {
      setState(r);
      if (r.ok) setUnsaved(null);
    });
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    const next = gpxLine(await file.text());
    if (next.length === 0) return setState({ error: 'در این فایل مسیری پیدا نشد.' });
    setMode('view');
    change(next);
  };
  const unknown = route.difficultyBreakdown.filter((f) => f.sub === null).map((f) => f.key);

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">خط مسیر</h2>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant={mode === 'draw' ? 'primary' : 'secondary'}
            onClick={() => setMode(mode === 'draw' ? 'view' : 'draw')}
          >
            {mode === 'draw' ? 'انصراف از کشیدن' : 'کشیدن خط تازه'}
          </Button>
          <Button
            type="button"
            variant={mode === 'edit' ? 'primary' : 'secondary'}
            disabled={line.length < 2}
            onClick={() => setMode(mode === 'edit' ? 'view' : 'edit')}
          >
            {mode === 'edit' ? 'پایان جابه‌جایی' : 'جابه‌جا کردن نقطه‌ها'}
          </Button>
          <label className="text-sm">
            فایل GPX{' '}
            <input
              type="file"
              accept=".gpx,application/gpx+xml"
              onChange={(e) => {
                void readFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <Button
            type="button"
            className="ms-auto"
            disabled={!changed || saving || line.length < 2}
            onClick={() => startSaving(save)}
          >
            ذخیره‌ی خط مسیر
          </Button>
        </div>
      )}
      {mode === 'draw' && (
        <p className="text-sm text-zinc-600">
          روی جاده کلیک کن. برای تمام کردن Enter بزن یا روی نقطه‌ی آخر دوباره کلیک کن.
        </p>
      )}
      <RouteMap
        line={line}
        mode={mode}
        basemaps={basemaps}
        onChange={change}
        onDrawn={(next) => {
          change(next);
          setMode('view');
        }}
      />
      <p className="text-sm text-zinc-500">
        <span data-testid="route-points">{formatNumberFa(line.length)} نقطه</span>
        {changed && ' · ذخیره نشده'}
        {basemaps.length > 0
          ? ` · نقشه‌ی زمینه فقط برای ${basemaps.map((b) => b.nameFa).join('، ')}`
          : ' · نقشه‌ی زمینه نداریم: هنوز بسته‌ی آفلاینی ساخته نشده'}
      </p>
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <Fact label="مسافت" testId="route-distance">
          {route.distanceM === null ? '—' : `${fa(Math.round(route.distanceM / 100) / 10)} کیلومتر`}
        </Fact>
        <Fact label="صعود و بلندترین نقطه" testId="route-heights">
          {route.elevGainM === null || route.maxAltitudeM === null
            ? 'نامعلوم'
            : `${formatNumberFa(route.elevGainM)} متر · ${formatNumberFa(route.maxAltitudeM)} متر`}
        </Fact>
        <Fact label="سختی محاسبه‌شده" testId="route-difficulty">
          {route.difficultyAuto === null ? '—' : `${fa(route.difficultyAuto)} از ۱۰`}
        </Fact>
        <Fact label="در محاسبه نیامده" testId="route-unknown">
          {unknown.length ? unknown.map((k) => FACTOR_FA[k] ?? k).join('، ') : '—'}
        </Fact>
      </dl>
    </section>
  );
}

function Fact(p: { label: string; testId: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white p-3">
      <dt className="text-zinc-500">{p.label}</dt>
      <dd data-testid={p.testId}>{p.children}</dd>
    </div>
  );
}
