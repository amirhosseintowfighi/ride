import {
  formatDecimalFa,
  formatNumberFa,
  planCreditsFa,
  svgPath,
  type SharedTrip,
} from '@ride/shared';
import { pageCss } from '../web/page';

const esc = (s: string) =>
  s
    .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
    .replace(/&#60;/g, '&lt;')
    .replace(/&#62;/g, '&gt;');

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
    ? `<h2>نیمرخ ارتفاع</h2><svg viewBox="0 0 600 140" role="img" aria-label="نیمرخ ارتفاع"><path d="${svgPath(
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
${pageCss}
.note{background:var(--surface);border:1px solid var(--warning);border-radius:12px;padding:8px 16px}
dl{display:grid;grid-template-columns:1fr 1fr;gap:16px}dt,.axis,footer{color:var(--muted);font-size:.8125rem}dd{margin:0;font-size:1.25rem;font-weight:700}
svg{width:100%;background:var(--surface);border-radius:20px}path{fill:none;stroke:var(--accent);stroke-width:3;stroke-linejoin:round}
.axis{display:flex;justify-content:space-between;margin:0}
footer{margin-top:2rem}
</style></head><body>
<h1>${title}</h1>
${t.warnings.includes('mock_geometry') ? '<p class="note">مسیر نمایشی است و از جاده‌های واقعی نمی‌گذرد. با آن سفر نکنید.</p>' : ''}
<svg viewBox="-10 -10 620 420" role="img" aria-label="شکل مسیر"><path d="${svgPath(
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
