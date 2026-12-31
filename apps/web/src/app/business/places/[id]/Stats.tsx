import { formatJalaliDate, formatNumberFa, STAT_FA, type PlaceStats } from '@ride/shared';
import { Facts, Section } from '@/components/ui';

const KEYS = ['views', 'opens', 'calls', 'directions'] as const;

export function Stats({ stats }: { stats: PlaceStats }) {
  const busy = stats.filter((d) => KEYS.some((k) => d[k] > 0)).reverse();
  const sum = (k: (typeof KEYS)[number]) => stats.reduce((n, d) => n + d[k], 0);
  return (
    <Section id="stats" title="آمار سی روز گذشته" testId="stats">
      <Facts items={KEYS.map((k) => [STAT_FA[k], formatNumberFa(sum(k))] as const)} />
      <p className="text-muted">
        فقط جمع هر روز است و معلوم نیست چه کسی بوده. در وب همیشه شمرده می‌شود، در اپ فقط وقتی مکان
        نشان سپانسری دارد.
      </p>
      {busy.length > 0 && (
        <details>
          <summary className="link min-h-12 content-center font-medium">روزبه‌روز</summary>
          <div className="overflow-x-auto">
            <table className="w-full text-start">
              <thead>
                <tr className="border-b border-line text-caption text-muted">
                  {['روز', ...KEYS.map((k) => STAT_FA[k])].map((h) => (
                    <th key={h} scope="col" className="p-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {busy.map((d) => (
                  <tr key={d.day}>
                    <th scope="row" className="p-2 text-start font-medium whitespace-nowrap">
                      {formatJalaliDate(new Date(d.day))}
                    </th>
                    {KEYS.map((k) => (
                      <td key={k} className="p-2 tabular-nums">
                        {formatNumberFa(d[k])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </Section>
  );
}
