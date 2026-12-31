import { formatNumberFa, PLACEMENTS_FA, type AdminSponsorship, type Me } from '@ride/shared';
import { apiForRender, canWriteAds } from '@/lib/session';
import { Chip, Empty, Note, PageHead, Section, Summary } from '@/components/ui';
import { LimitsForm, PackageForm } from './Forms';

const box = 'card p-4';

export default async function SponsorshipPage() {
  if (!canWriteAds(await apiForRender<Me>('/me', '/sponsorship')))
    return <Note>فقط ویراستارها این صفحه را می‌بینند.</Note>;
  const { packages, limits, payment } = await apiForRender<AdminSponsorship>(
    '/admin/sponsorship',
    '/sponsorship',
  );
  return (
    <main className="space-y-10">
      <PageHead
        title="بسته‌ها و سقف‌ها"
        note={
          payment === 'none'
            ? 'پرداخت وصل نیست، پس کسب‌وکارها نمی‌توانند چیزی بخرند.'
            : payment === 'zarinpal'
              ? 'پرداخت با زرین‌پال است و پول واقعی جابه‌جا می‌شود.'
              : 'پرداخت آزمایشی است: خرید تا آخر انجام می‌شود ولی پولی جابه‌جا نمی‌شود.'
        }
      />
      <Section
        title="بسته‌ها"
        note="هر بسته برای یک مکان است و خودکار تمدید نمی‌شود. کمپین‌های خریده‌شده با نام، مدت و قیمت روز خرید می‌مانند."
      >
        <details className={box} data-testid="new-package">
          <Summary>بسته‌ی تازه</Summary>
          <div className="mt-4">
            <PackageForm />
          </div>
        </details>
        {packages.length === 0 && <Empty>هنوز بسته‌ای نیست و کسی نمی‌تواند نشان بخرد.</Empty>}
        <ul className="space-y-4">
          {packages.map((p) => (
            <li key={p.id} className={box} data-testid="package">
              <p>
                <span className="font-bold">{p.name}</span> · {formatNumberFa(p.days)} روز ·{' '}
                {formatNumberFa(p.priceToman)} تومان{p.launch && ' (قیمت شروع)'} ·{' '}
                {PLACEMENTS_FA[p.placement]} ·{' '}
                <Chip tone={p.active ? 'good' : 'off'}>
                  {p.active ? 'فروخته می‌شود' : 'فروخته نمی‌شود'}
                </Chip>
              </p>
              <details>
                <Summary quiet>تغییر</Summary>
                <div className="mt-4">
                  <PackageForm now={p} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="سقف‌ها">
        <div className={box} data-testid="limits">
          <LimitsForm limits={limits} />
        </div>
      </Section>
    </main>
  );
}
