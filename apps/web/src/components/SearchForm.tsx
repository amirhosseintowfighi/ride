/** A plain form: search works before any script has loaded. */
export function SearchForm({ q }: { q?: string }) {
  return (
    <form action="/search" role="search" className="flex gap-2">
      <label className="flex-1">
        <span className="sr-only">نام شهر، مکان یا مسیر</span>
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={80}
          required
          placeholder="نام شهر، مکان یا مسیر"
          className="min-h-14 w-full rounded-lg border-2 border-edge bg-white px-4 text-lg text-asphalt placeholder:text-dust"
        />
      </label>
      <button type="submit" className="min-h-14 rounded-lg bg-go px-6 text-lg font-bold text-white">
        بگرد
      </button>
    </form>
  );
}
