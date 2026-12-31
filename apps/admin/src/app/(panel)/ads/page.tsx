import type { AdsOverview, Me } from '@ride/shared';
import { AD_SLOTS_FA, jalaliDayNumeric } from '@ride/shared';
import Link from 'next/link';
import { apiForRender, canWriteAds } from '@/lib/session';
import { Chip, Empty, PageHead, Section, Summary } from '@/components/ui';
import { countsFa, periodFa } from './fields';
import { AdForm, DeleteAd, SlotSwitch } from './Forms';

const box = 'card p-4';
const dates = (p: { startsOn: string; endsOn: string }) =>
  `از ${jalaliDayNumeric(p.startsOn)} تا ${jalaliDayNumeric(p.endsOn)}`;

export default async function AdsPage() {
  const [me, o] = await Promise.all([
    apiForRender<Me>('/me', '/ads'),
    apiForRender<AdsOverview>('/admin/ads', '/ads'),
  ]);
  const canWrite = canWriteAds(me);
  return (
    <main className="space-y-10">
      <PageHead
        title="تبلیغ‌ها"
        note="فقط در پنج صفحه‌ی زیر، همیشه با کلمه‌ی «تبلیغ». روی نقشه، در مسیریابی، هنگام ثبت سفر و در کمک اضطراری هیچ‌وقت تبلیغ نیست. عددها از روز اول‌اند و ثبت نمی‌شود چه کسی دیده است."
      />

      <Section
        title="جاها"
        note={
          <>
            جایی که تبلیغ مستقیم ندارد{' '}
            {o.network === 'none' ? (
              'خالی می‌ماند؛ شبکه‌ی تبلیغی وصل نیست.'
            ) : (
              <>
                از شبکه‌ی <code dir="ltr">{o.network}</code> پر می‌شود
                {o.network === 'mock' && ' (آگهی نمونه، برای آزمایش)'}.
              </>
            )}
          </>
        }
      >
        <ul className="space-y-4">
          {o.placements.map((p) => (
            <li
              key={p.slot}
              className={`${box} flex flex-wrap items-center gap-4`}
              data-testid={`slot-${p.slot}`}
            >
              <span className="font-bold">{AD_SLOTS_FA[p.slot]}</span>
              <Chip tone={p.enabled ? 'good' : 'off'}>{p.enabled ? 'روشن است' : 'خاموش است'}</Chip>
              <span className="text-muted">{countsFa(p)}</span>
              {canWrite && (
                <span className="ms-auto">
                  <SlotSwitch slot={p.slot} enabled={p.enabled} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="تبلیغ‌های مستقیم">
        {canWrite && (
          <details className={box} data-testid="new-ad">
            <Summary>تبلیغ تازه</Summary>
            <div className="mt-4">
              <AdForm />
            </div>
          </details>
        )}
        {o.ads.length === 0 && <Empty>هنوز تبلیغی ثبت نشده.</Empty>}
        <ul className="space-y-4">
          {o.ads.map((a) => (
            <li key={a.id} className={`${box} space-y-1`} data-testid="ad">
              <p>
                <span className="font-bold">{a.title}</span> · {a.advertiser} ·{' '}
                <span className="font-bold">{periodFa(a)}</span>
              </p>
              <p className="text-muted">
                {dates(a)} · {a.slots.map((s) => AD_SLOTS_FA[s]).join('، ')}
              </p>
              <p>{countsFa(a)}</p>
              {canWrite && (
                <details>
                  <Summary quiet>تغییر</Summary>
                  <div className="mt-4">
                    <AdForm ad={a} />
                    <DeleteAd id={a.id} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="مکان‌های سپانسری"
        note={
          <>
            از صفحه‌ی هر{' '}
            <Link href="/places" className="link">
              مکان
            </Link>{' '}
            تنظیم می‌شود. آن‌ها که کسب‌وکارها خریده‌اند در{' '}
            <Link href="/campaigns" className="link">
              کمپین‌ها
            </Link>{' '}
            هستند. «دیده شد» یعنی در نتیجه‌ی جست‌وجو، «باز شد» یعنی کارتش.
          </>
        }
      >
        {o.places.length === 0 && <Empty>هیچ مکانی سپانسری نیست.</Empty>}
        <ul className="space-y-4">
          {o.places.map((p) => (
            <li
              key={p.placeId}
              className={`${box} space-y-1`}
              data-testid={`sponsored-${p.placeId}`}
            >
              <p>
                <Link href={`/places/${p.placeId}`} className="link">
                  {p.placeName}
                </Link>{' '}
                · {p.label} · <span className="font-bold">{periodFa(p)}</span>
              </p>
              <p className="text-muted">{dates(p)}</p>
              <p>{countsFa(p)}</p>
            </li>
          ))}
        </ul>
      </Section>
    </main>
  );
}
