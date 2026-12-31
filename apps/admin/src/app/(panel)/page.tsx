import { formatJalaliDate, t } from '@ride/shared';
import { Chip, Note, PageHead } from '@/components/ui';
import { getJson, type HealthResponse, type ReadyResponse } from '@/lib/api';

export const dynamic = 'force-dynamic';

const PROVIDER_LABELS: Record<string, string> = {
  tiles: 'نقشه و بسته‌های آفلاین',
  geocoding: 'جست‌وجوی مکان',
  routing: 'مسیریابی',
  elevation: 'ارتفاع',
  roadAttributes: 'نوع جاده',
  weather: 'هواشناسی',
  notification: 'پیامک و اعلان',
  ads: 'شبکه‌ی تبلیغ',
  storage: 'ذخیره‌ی فایل',
};

export default async function HomePage() {
  const [health, ready] = await Promise.all([
    getJson<HealthResponse>('/health'),
    getJson<ReadyResponse>('/health/ready'),
  ]);

  return (
    <main className="space-y-6">
      <PageHead title={`${t('app.name')} · پنل مدیریت`} note={formatJalaliDate(new Date())} />
      <section aria-labelledby="health-title" className="space-y-4">
        <h2 id="health-title" className="text-h2">
          {t('health.title')}
        </h2>
        {!health ? (
          <div role="status">
            <Note tone="error">
              سرور API در دسترس نیست. اول <code dir="ltr">pnpm dev</code> را اجرا کن.
            </Note>
          </div>
        ) : (
          <>
            <p role="status">
              {ready?.status === 'ready' ? (
                <Chip tone="good">{t('health.ok')}</Chip>
              ) : (
                <Chip tone="waiting">{t('health.degraded')}</Chip>
              )}
            </p>
            <div className="table-card max-w-2xl">
              <table>
                <tbody className="[&>tr:first-child]:border-t-0">
                  {Object.entries(health.providers).map(([key, impl]) => (
                    <tr key={key}>
                      <td>{PROVIDER_LABELS[key] ?? key}</td>
                      <td className="text-end" dir="ltr">
                        {impl === 'mock' ? <Chip tone="mock">{impl}</Chip> : impl}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
