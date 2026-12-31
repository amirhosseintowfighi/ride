import type { CuratedRoute } from '@ride/shared';

export function Photos({ photos, name }: { photos: CuratedRoute['photos']; name: string }) {
  const ready = photos.filter((p) => p.mediumUrl);
  if (!ready.length) return null;
  return (
    <ul className="flex snap-x gap-3 overflow-x-auto pb-2" aria-label="عکس‌ها">
      {ready.map((p, i) => (
        <li key={p.id} className="w-[85%] shrink-0 snap-start only:w-full sm:w-3/5">
          <img
            src={p.mediumUrl!}
            alt={p.caption ?? `عکس ${name}`}
            width={p.width ?? undefined}
            height={p.height ?? undefined}
            loading={i ? 'lazy' : 'eager'}
            className="aspect-3/2 w-full rounded-card bg-surface object-cover"
          />
          {p.caption && <p className="text-caption text-muted">{p.caption}</p>}
        </li>
      ))}
    </ul>
  );
}
