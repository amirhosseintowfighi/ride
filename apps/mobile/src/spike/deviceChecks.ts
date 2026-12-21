/** Verdicts for the device checks (docs/manual-tests/M0.md). Pure, so the rules are unit-tested. */
export interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

/** A row's first child sits on the right only when the native layout direction is really RTL. */
export const rtlCheck = (isRTL: boolean, firstX: number, secondX: number): Check => ({
  name: 'rtl',
  ok: isRTL && firstX > secondX,
  detail: `isRTL=${isRTL} firstX=${Math.round(firstX)} secondX=${Math.round(secondX)}`,
});

/** An unknown family falls back to the system font, so a loaded font must measure differently. */
export const fontCheck = (vazirmatnWidth: number, unknownFamilyWidth: number): Check => ({
  name: 'font',
  ok: vazirmatnWidth > 0 && Math.abs(vazirmatnWidth - unknownFamilyWidth) > 2,
  detail: `vazirmatn=${vazirmatnWidth.toFixed(1)} fallback=${unknownFamilyWidth.toFixed(1)}`,
});

/** Labels are only "rendered" once MapLibre has the tile, the glyphs and a placement for them. */
export function mapCheck(labels: string[], roads: number): Check {
  const persian = [...new Set(labels.filter((l) => /[\u0600-\u06ff]/.test(l)))];
  return {
    name: 'map',
    ok: persian.length > 0 && roads > 0,
    detail: `roads=${roads} labels=${persian.slice(0, 5).join('،')}`,
  };
}
