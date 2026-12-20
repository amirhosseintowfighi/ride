import { formatJalaliDate, t } from '@ride/shared';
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
  payment: 'پرداخت',
  storage: 'ذخیره‌ی فایل',
};

export default async function HomePage() {
  const [health, ready] = await Promise.all([
    getJson<HealthResponse>('/health'),
    getJson<ReadyResponse>('/health/ready'),
  ]);

  return (
    <main className="mx-auto max-w-3xl p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">{t('app.name')} · پنل مدیریت</h1>
        <p className="mt-1 text-zinc-500">{formatJalaliDate(new Date())}</p>
      </header>

      <section
        aria-labelledby="health-title"
        className="rounded-xl border border-zinc-200 bg-white p-6"
      >
        <h2 id="health-title" className="mb-4 text-xl font-semibold">
          {t('health.title')}
        </h2>

        {!health ? (
          <p role="status" className="text-red-700">
            سرور API در دسترس نیست. اول <code dir="ltr">pnpm dev</code> را اجرا کن.
          </p>
        ) : (
          <>
            <p
              role="status"
              className={ready?.status === 'ready' ? 'text-emerald-700' : 'text-amber-700'}
            >
              {ready?.status === 'ready' ? t('health.ok') : t('health.degraded')}
            </p>
            <table className="mt-4 w-full text-sm">
              <tbody>
                {Object.entries(health.providers).map(([key, impl]) => (
                  <tr key={key} className="border-t border-zinc-100">
                    <td className="py-2">{PROVIDER_LABELS[key] ?? key}</td>
                    <td className="py-2 text-end" dir="ltr">
                      <span className={impl === 'mock' ? 'text-amber-700' : ''}>{impl}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </main>
  );
}
