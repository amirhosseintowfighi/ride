import { formatDecimalFa, formatNumberFa, planCreditsFa, type SharedTrip } from '@ride/shared';

const esc = (s: string) =>
  s
    .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
    .replace(/&#60;/g, '&lt;')
    .replace(/&#62;/g, '&gt;');

/** SVG path of values scaled into a box; y grows downwards. */
function path(xs: readonly number[], ys: readonly number[], w: number, h: number, square: boolean) {
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sx = w / Math.max(x1 - x0, 1e-9);
  const sy = h / Math.max(y1 - y0, 1e-9);
  const [kx, ky] = square ? [Math.min(sx, sy), Math.min(sx, sy)] : [sx, sy];
  const [dx, dy] = [(w - (x1 - x0) * kx) / 2, (h - (y1 - y0) * ky) / 2];
  return xs
    .map(
      (x, i) =>
        `${i ? 'L' : 'M'}${(dx + (x - x0) * kx).toFixed(1)} ${(h - dy - (ys[i]! - y0) * ky).toFixed(1)}`,
    )
    .join('');
}

const every = <T>(list: readonly T[], max: number) => {
  const step = Math.ceil(list.length / max);
  return list.filter((_, i) => i % step === 0 || i === list.length - 1);
};

/** A self-contained page: no scripts, no foreign assets, nothing about the rider. */
export function sharePage(t: SharedTrip): string {
  const line = every(t.geometry, 1500);
  const shrink = Math.cos(((line[0]?.[1] ?? 0) * Math.PI) / 180);
  const minutes = Math.round(t.durationS / 60);
  const hours = Math.floor(minutes / 60);
  const duration = [
    hours > 0 ? `${formatNumberFa(hours)} ساعت` : '',
    minutes % 60 > 0 ? `${formatNumberFa(minutes % 60)} دقیقه` : '',
  ]
    .filter(Boolean)
    .join(' و ');
  const { unpavedShare } = t.roads;
  const facts: [string, string][] = [
    ['مسافت', `${formatNumberFa(Math.round(t.distanceM / 1000))} کیلومتر`],
    ['زمان سواری', duration],
    ['سختی', `${formatDecimalFa(t.difficulty.score)} از ${formatNumberFa(10)}`],
    [
      'خاکی',
      unpavedShare === null ? 'نامشخص' : `${formatNumberFa(Math.round(unpavedShare * 100))}٪`,
    ],
  ];
  if (t.elevation)
    facts.push(
      ['مجموع صعود', `${formatNumberFa(t.elevation.gainM)} متر`],
      ['بلندترین نقطه', `${formatNumberFa(t.elevation.maxM)} متر`],
    );
  const title = esc(t.title);
  const chart = t.profile.elevationM
    ? `<h2>نیمرخ ارتفاع</h2><svg viewBox="0 0 600 140" role="img" aria-label="نیمرخ ارتفاع"><path d="${path(
        t.profile.distM.map((d) => -d),
        t.profile.elevationM,
        600,
        130,
        false,
      )}"/></svg><p class="axis"><span>شروع</span><span>پایان</span></p>`
    : '';
  const credits = planCreditsFa(t)
    .map((c) => `<br>${c}`)
    .join('');
  return `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>
body{font-family:Vazirmatn,Tahoma,sans-serif;margin:0 auto;max-width:640px;padding:16px;background:#fff;color:#111;line-height:1.7}
h1{font-size:1.5rem;margin:.5rem 0}h2{font-size:1rem;margin:1.5rem 0 .5rem}
.note{background:#fef3c7;border:1px solid #b45309;border-radius:8px;padding:8px 12px}
dl{display:grid;grid-template-columns:1fr 1fr;gap:12px}dt{color:#555;font-size:.9rem}dd{margin:0;font-size:1.2rem;font-weight:700}
svg{width:100%;background:#f5f5f4;border-radius:8px}path{fill:none;stroke:#c2410c;stroke-width:3;stroke-linejoin:round}
.axis{display:flex;justify-content:space-between;margin:0;color:#555;font-size:.85rem}
footer{margin-top:2rem;color:#555;font-size:.85rem}
</style></head><body>
<h1>${title}</h1>
${t.warnings.includes('mock_geometry') ? '<p class="note">مسیر نمایشی است و از جاده‌های واقعی نمی‌گذرد. با آن سفر نکنید.</p>' : ''}
<svg viewBox="-10 -10 620 420" role="img" aria-label="شکل مسیر"><path d="${path(
    line.map((p) => p[0] * shrink),
    line.map((p) => p[1]),
    600,
    400,
    true,
  )}"/></svg>
<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
${t.warnings.includes('motorway_unchecked') ? '<p class="note">معلوم نیست این مسیر از آزادراه می‌گذرد یا نه. تابلوها را ببینید.</p>' : ''}
${chart}
${chart && t.warnings.includes('mock_elevation') ? '<p class="note">ارتفاع‌ها نمایشی است، نه ارتفاع واقعی.</p>' : ''}
<footer>زمان و سختی تخمینی است. وضعیت راه را پیش از حرکت بپرسید.${credits}</footer>
</body></html>`;
}
