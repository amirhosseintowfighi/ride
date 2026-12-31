import { Icon } from '@ride/ui/web';

const FRAME = { home: 'glass', map: 'glass-map' };

/** A plain form: search works before any script has loaded. */
export function SearchForm({ q, over }: { q?: string; over?: keyof typeof FRAME }) {
  return (
    <form
      action="/search"
      role="search"
      className={`flex items-center gap-2 p-1.5 ps-4 ${over ? FRAME[over] : 'rounded-glass border border-control-line bg-surface'}`}
    >
      <Icon name="search" size={22} className="shrink-0" />
      <label className="min-w-0 flex-1">
        <span className="sr-only">نام شهر، مکان یا مسیر</span>
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={80}
          required
          placeholder="نام شهر، مکان یا مسیر"
          className={`min-h-12 w-full rounded-control bg-transparent px-1 text-base text-ink ${over ? 'placeholder:text-ink' : 'placeholder:text-muted'}`}
        />
      </label>
      <button
        type="submit"
        className="ui-press min-h-12 rounded-[18px] bg-accent px-5 text-base font-bold text-accent-ink transition-opacity hover:opacity-90"
      >
        بگرد
      </button>
    </form>
  );
}
