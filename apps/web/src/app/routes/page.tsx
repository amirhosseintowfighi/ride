import type { Metadata } from 'next';
import { connection } from 'next/server';
import { RouteList } from '@/components/RouteList';
import { getRoutes } from '@/lib/api';

export const metadata: Metadata = {
  title: 'مسیرهای پیشنهادی موتورسواری',
  description: 'مسیرهای پیشنهادی رکاب با مسافت، سختی، نقشه و نظر موتورسوارها.',
  alternates: { canonical: '/routes' },
};

export default async function RoutesPage() {
  await connection();
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-extrabold">مسیرهای پیشنهادی</h1>
      <RouteList routes={await getRoutes()} />
    </div>
  );
}
