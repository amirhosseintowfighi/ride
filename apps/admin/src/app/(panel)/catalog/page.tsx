import type { Me, MotorcycleModel } from '@ride/shared';
import { formatNumberFa } from '@ride/shared';
import { Icon } from '@ride/ui/web';
import Link from 'next/link';
import { Chip, Empty, LinkButton, PageHead } from '@/components/ui';
import { apiForRender, canWriteCatalog } from '@/lib/session';
import { CATEGORY_FA } from './fields';

export default async function CatalogPage() {
  const [me, models] = await Promise.all([
    apiForRender<Me>('/me', '/catalog'),
    apiForRender<MotorcycleModel[]>('/motorcycle-models', '/catalog'),
  ]);

  return (
    <main className="space-y-6">
      <PageHead title="کاتالوگ موتورسیکلت">
        {canWriteCatalog(me) && (
          <LinkButton href="/catalog/new" className="ms-auto">
            <Icon name="plus" size={20} />
            افزودن مدل
          </LinkButton>
        )}
      </PageHead>
      {models.length === 0 ? (
        <Empty>هنوز مدلی ثبت نشده. برای داده‌ی نمونه دستور pnpm db:seed را اجرا کن.</Empty>
      ) : (
        <div className="table-card">
          <table>
            <thead>
              <tr>
                <th>مدل</th>
                <th>دسته</th>
                <th>باک</th>
                <th>وزن</th>
                <th>پارامترها</th>
                <th>منبع</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr key={m.id}>
                  <td dir="ltr">
                    <Link href={`/catalog/${m.id}`} className="link">
                      {m.make} {m.model} ({m.yearFrom}
                      {m.yearTo ? `–${m.yearTo}` : '+'})
                    </Link>
                  </td>
                  <td>{CATEGORY_FA[m.category]}</td>
                  <td>{formatNumberFa(m.tankL, { fractionDigits: 1 })} لیتر</td>
                  <td>
                    {formatNumberFa(m.massKg)} کیلوگرم{!m.massIncludesFuel && ' (بدون سوخت)'}
                  </td>
                  <td>{m.paramSource === 'estimate' ? 'تخمین مهندسی' : 'داده‌ی سازنده'}</td>
                  <td>{m.source === 'seed' ? <Chip tone="mock">نمونه</Chip> : m.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
