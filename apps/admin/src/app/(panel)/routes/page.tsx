import type { AdminRouteSummary, Me } from '@ride/shared';
import { formatNumberFa, toPersianDigits } from '@ride/shared';
import Link from 'next/link';
import { apiForRender, canWriteRoutes } from '@/lib/session';
import { SOURCE_FA } from '../places/fields';
import { STATUS_FA } from './fields';

export default async function RoutesPage() {
  const [me, routes] = await Promise.all([
    apiForRender<Me>('/me', '/routes'),
    apiForRender<AdminRouteSummary[]>('/admin/routes', '/routes'),
  ]);
  return (
    <main>
      <div className="mb-6 flex items-center gap-4">
        <h1 className="text-2xl font-bold">مسیرها</h1>
        <span className="text-sm text-zinc-500">{formatNumberFa(routes.length)} مسیر</span>
        {canWriteRoutes(me) && (
          <Link
            href="/routes/new"
            className="ms-auto rounded-md bg-orange-700 px-4 py-2 text-sm text-white"
          >
            مسیر تازه
          </Link>
        )}
      </div>
      {routes.length === 0 ? (
        <p className="text-zinc-500">هنوز مسیری نیست.</p>
      ) : (
        <table className="w-full bg-white text-sm">
          <thead className="text-zinc-500">
            <tr className="border-b">
              {['عنوان', 'وضعیت', 'منبع', 'مسافت', 'سختی', 'امتیاز'].map((h) => (
                <th key={h} className="p-2 text-start">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {routes.map((r) => (
              <tr key={r.id} className="border-b border-zinc-100">
                <td className="p-2">
                  <Link href={`/routes/${r.id}`} className="text-orange-800 hover:underline">
                    {r.title}
                  </Link>
                  {r.premium && ' · ویژه'}
                </td>
                <td className="p-2">{STATUS_FA[r.status]}</td>
                <td className="p-2">{SOURCE_FA[r.source]}</td>
                <td className="p-2">
                  {r.distanceM === null
                    ? '—'
                    : `${formatNumberFa(Math.round(r.distanceM / 1000))} کیلومتر`}
                </td>
                <td className="p-2">
                  {formatDifficulty(r.difficultyOverride ?? r.difficultyAuto)}
                  {r.difficultyOverride !== null && ' (دستی)'}
                </td>
                <td className="p-2">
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
      )}
    </main>
  );
}

function formatDifficulty(d: number | null) {
  return d === null ? '—' : toPersianDigits(String(d).replace('.', '٫'));
}
