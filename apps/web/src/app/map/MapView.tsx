'use client';
import { formatNumberFa, type MapPlaces, type PlaceCategory } from '@ride/shared';
import { placeSymbol } from '@ride/ui';
import {
  addSymbols,
  coloursOf,
  createMap,
  nameLabels,
  type Basemap,
  type maplibregl,
} from '@ride/webmap';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { countSponsored } from '@/components/CountSponsored';
import { SearchForm } from '@/components/SearchForm';
import { button, PaidBadge, placeIcon } from '@/components/ui';

type Dot = MapPlaces['places'][number];
const CLOSE_ZOOM = 9;
/** from here on places are symbols, further away dots */
const SYMBOL_ZOOM = 11;
const dots = (places: Dot[], categories: PlaceCategory[]) => ({
  type: 'FeatureCollection' as const,
  features: places.map((p) => ({
    type: 'Feature' as const,
    properties: {
      ...p,
      symbol: placeSymbol(categories.find((c) => c.key === p.category)?.icon, p.verified),
    },
    geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
  })),
});
const inside = ([a, b, c, d]: readonly number[], { lng, lat }: maplibregl.LngLat) =>
  lng >= a! && lng <= c! && lat >= b! && lat <= d!;

export function MapView({
  basemaps,
  categories,
  category: first,
  place,
  start,
}: {
  basemaps: Basemap[];
  categories: PlaceCategory[];
  category: string | null;
  place: string | null;
  start: { center: [number, number]; zoom: number } | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [category, setCategory] = useState(first);
  const [open, setOpen] = useState<Dot | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'more' | 'error'>('loading');
  /** close to the ground, but only the small map of the country lies there */
  const [rough, setRough] = useState(false);
  const wanted = useRef(place);
  const initial = useRef({ basemaps, start });
  const known = useRef(categories);

  useEffect(() => {
    const { basemaps, start } = initial.current;
    let gone = false;
    // in a wide, low window the north of the country would lie under the search
    const wide = window.innerWidth >= 1024;
    const below = wide && !start ? { fitBoundsOptions: { padding: { top: 170 } } } : {};
    const m = createMap(box.current!, basemaps, { ...start, ...below }, async (ready) => {
      await addSymbols(ready);
      if (gone) return;
      const colours = coloursOf(ready);
      ready.addSource('places', {
        type: 'geojson',
        data: dots([], []),
        cluster: true,
        clusterMaxZoom: 11,
        clusterRadius: 45,
      });
      const single: maplibregl.FilterSpecification = ['!', ['has', 'point_count']];
      ready.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'places',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': colours.disc,
          'circle-stroke-color': colours.ring,
          'circle-stroke-width': 2,
          'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 100, 26],
        },
      });
      ready.addLayer({
        id: 'places',
        type: 'circle',
        source: 'places',
        filter: single,
        maxzoom: SYMBOL_ZOOM,
        paint: {
          'circle-color': [
            'match',
            ['get', 'category'],
            'hospital',
            colours.dangerDot,
            colours.dot,
          ],
          'circle-stroke-color': colours.halo,
          'circle-stroke-width': 2,
          'circle-radius': 6,
        },
      });
      ready.addLayer({
        id: 'place-symbols',
        type: 'symbol',
        source: 'places',
        filter: single,
        minzoom: SYMBOL_ZOOM,
        layout: {
          'icon-image': ['get', 'symbol'],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
      // nothing to see: it only finds the paid ones, which must carry their label at every zoom
      ready.addLayer({
        id: 'paid',
        type: 'circle',
        source: 'places',
        filter: ['all', single, ['get', 'sponsored']],
        paint: { 'circle-radius': 1, 'circle-opacity': 0 },
      });
      nameLabels(ready, ['clusters'], (p) => formatNumberFa(Number(p.point_count)), {
        key: (p) => String(p.cluster_id),
        max: 200,
        anchor: 'center',
        css: `color:${colours.symbol};font-weight:700;font-size:14px`,
      });
      nameLabels(ready, ['paid'], () => 'سپانسری', {
        key: (p) => String(p.id),
        max: 200,
        anchor: 'top',
        offset: [0, 16],
        css: 'background:var(--ui-surface);color:var(--ui-ink);border:1px solid var(--ui-ink);border-radius:6px;padding:0 6px;font-size:13px',
      });
      nameLabels(ready, ['place-symbols'], (p) => String(p.name), {
        minZoom: 13,
        offset: [0, -14],
      });
      setMap(ready);
    });
    const look = () =>
      setRough(
        m.getZoom() >= CLOSE_ZOOM && !basemaps.some((b) => b.bbox && inside(b.bbox, m.getCenter())),
      );
    look();
    m.on('moveend', look);
    m.on('click', ['places', 'place-symbols'], (e) => {
      const p = e.features?.[0]?.properties as Dot | undefined;
      if (!p) return;
      setOpen(p);
      if (p.sponsored) countSponsored('click', [p.id]);
    });
    m.on('click', 'clusters', (e) => {
      const f = e.features?.[0];
      if (!f) return;
      void (m.getSource('places') as maplibregl.GeoJSONSource)
        .getClusterExpansionZoom(Number(f.properties.cluster_id))
        .then((zoom) =>
          m.easeTo({ center: (f.geometry as { coordinates: [number, number] }).coordinates, zoom }),
        );
    });
    for (const layer of ['places', 'place-symbols', 'clusters']) {
      m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
    }
    return () => {
      gone = true;
      m.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    let stop = new AbortController();
    const load = async () => {
      stop.abort();
      stop = new AbortController();
      const { signal } = stop;
      const b = map.getBounds();
      const query = new URLSearchParams({
        bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]
          .map((v) => v.toFixed(4))
          .join(),
        ...(category && { category }),
      });
      try {
        const res = await fetch(`/api/places?${query}`, { signal });
        if (!res.ok) throw new Error(String(res.status));
        const { places, more } = (await res.json()) as MapPlaces;
        (map.getSource('places') as maplibregl.GeoJSONSource).setData(dots(places, known.current));
        setState(more ? 'more' : 'ok');
        const asked = places.find((p) => p.id === wanted.current);
        if (asked) setOpen(asked);
        wanted.current = null;
      } catch {
        if (!signal.aborted) setState('error');
      }
    };
    void load();
    map.on('moveend', load);
    return () => {
      stop.abort();
      map.off('moveend', load);
    };
  }, [map, category]);

  const choose = (key: string | null) => {
    setCategory(key);
    setOpen(null);
    window.history.replaceState(null, '', key ? `/map?category=${key}` : '/map');
  };
  const chip = (on: boolean) =>
    `ui-press flex min-h-12 shrink-0 items-center gap-2 px-4 font-medium transition-colors ${on ? 'rounded-glass border border-accent bg-accent text-accent-ink' : 'glass-map'}`;
  const note =
    state === 'error'
      ? 'مکان‌ها نیامدند. اینترنت را ببین و نقشه را کمی جابه‌جا کن.'
      : state === 'more'
        ? 'مکان‌ها زیادند و همه نشان داده نمی‌شوند. نزدیک‌تر برو یا یک دسته انتخاب کن.'
        : !basemaps.length
          ? 'نقشه‌ی زمینه هنوز آماده نیست. فقط جای مکان‌ها را می‌بینی.'
          : rough
            ? 'نقشه‌ی دقیق این منطقه را هنوز نداریم. راه‌ها اینجا تقریبی‌اند.'
            : null;

  return (
    <div className="relative min-h-[70dvh] flex-1">
      <div ref={box} dir="ltr" data-testid="map" data-state={state} className="absolute! inset-0" />
      {/* the bar of the page lies above it; between the parts the map can be touched */}
      <div className="pointer-events-none absolute inset-x-0 top-(--bar) z-10 mx-auto max-w-6xl space-y-2 p-2 pt-0 *:pointer-events-auto lg:flex lg:items-start lg:gap-2 lg:space-y-0 lg:has-[>p]:flex-wrap">
        <div className="max-w-md lg:w-88 lg:shrink-0">
          <SearchForm over="map" />
        </div>
        <div
          className="-mx-2 flex gap-2 overflow-x-auto px-2 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 lg:min-w-0 lg:flex-1 lg:py-1.5"
          role="group"
          aria-label="دسته‌ی مکان"
        >
          <button
            type="button"
            aria-pressed={!category}
            className={chip(!category)}
            onClick={() => choose(null)}
          >
            همه
          </button>
          {categories.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={category === c.key}
              className={chip(category === c.key)}
              onClick={() => choose(c.key)}
            >
              <Icon name={placeIcon(c.icon)} size={20} />
              {c.nameFa}
            </button>
          ))}
        </div>
        {note && (
          <p role="status" className="card w-fit max-w-md px-4 py-2">
            {note}
          </p>
        )}
      </div>
      {open && (
        <div
          data-testid="place-card"
          className="glass-map absolute start-2 end-18 bottom-10 z-10 max-w-md space-y-3 p-4 sm:start-4"
        >
          <button
            type="button"
            aria-label="بستن"
            className="absolute end-1 top-1 grid size-12 place-items-center rounded-glass"
            onClick={() => setOpen(null)}
          >
            <Icon name="close" />
          </button>
          <p className="pe-10 text-h2">{open.name}</p>
          <p className="flex flex-wrap items-center gap-2">
            {open.sponsored && <PaidBadge>سپانسری</PaidBadge>}
            <span>
              {categories.find((c) => c.key === open.category)?.nameFa}،{' '}
              {open.verified ? 'تأییدشده' : 'تأییدنشده'}
            </span>
          </p>
          <Link href={`/places/${open.id}`} className={button.main}>
            مشخصات و نظرها
          </Link>
        </div>
      )}
    </div>
  );
}
