import type { AdminRouteSummary, Me } from '@ride/shared';
import { formatNumberFa, toPersianDigits } from '@ride/shared';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { Chip, Empty, LinkButton, PageHead } from '@/components/ui';
import { apiForRender, canWriteRoutes } from '@/lib/session';
import { SOURCE_FA } from '../places/fields';
import { STATUS_FA, STATUS_TONE } from './fields';

export default async function RoutesPage() {
  const [me, routes] = await Promise.all([
    apiForRender<Me>('/me', '/routes'),
    apiForRender<AdminRouteSummary[]>('/admin/routes', '/routes'),
  ]);
  return (
    <main className="space-y-6">
      <PageHead title="مسیرها">
        <span className="text-muted">{formatNumberFa(routes.length)} مسیر</span>
        {canWriteRoutes(me) && (
          <LinkButton href="/routes/new" className="ms-auto">
            <Icon name="plus" size={20} />
            مسیر تازه
          </LinkButton>
        )}
      </PageHead>
      {routes.length === 0 ? (
        <Empty art="noRoutes">هنوز مسیری نیست.</Empty>
      ) : (
        <div className="table-card">
          <table>
            <thead>
              <tr>
                {['عنوان', 'وضعیت', 'منبع', 'مسافت', 'سختی', 'امتیاز'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {routes.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/routes/${r.id}`} className="link">
                      {r.title}
                    </Link>
                  </td>
                  <td>
                    <Chip tone={STATUS_TONE[r.status]}>{STATUS_FA[r.status]}</Chip>
                  </td>
                  <td>
                    {r.source === 'seed' ? (
                      <Chip tone="mock">{SOURCE_FA.seed}</Chip>
                    ) : (
                      SOURCE_FA[r.source]
                    )}
                  </td>
                  <td>
                    {r.distanceM === null
                      ? '—'
                      : `${formatNumberFa(Math.round(r.distanceM / 1000))} کیلومتر`}
                  </td>
                  <td>
                    {formatDifficulty(r.difficultyOverride ?? r.difficultyAuto)}
                    {r.difficultyOverride !== null && ' (دستی)'}
                  </td>
                  <td>
                    {r.rating
                      ? toPersianDigits(
                          `${r.rating.avg.toFixed(1).replace('.', '٫')} (${r.rating.count})`,
                        )
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

function formatDifficulty(d: number | null) {
  return d === null ? '—' : toPersianDigits(String(d).replace('.', '٫'));
}
