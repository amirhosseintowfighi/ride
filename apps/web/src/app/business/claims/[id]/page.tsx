import {
  CLAIM_KIND_FA,
  CLAIM_PROOF_FA,
  formatNumberFa,
  MAX_CLAIM_PHOTOS,
  openingHoursFa,
  toPersianDigits,
  type ClaimPhotoPurpose,
} from '@ride/shared';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Note, Page } from '@/components/ui';
import { getCategories } from '@/lib/api';
import { ClaimPhotoForm, WithdrawClaim } from '../../forms';
import { CLAIM_STATUS_FA } from '../../labels';
import { getMyBusiness, mayAsk } from '../../mine';

export default async function ClaimStatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await getMyBusiness(`/business/claims/${encodeURIComponent(id)}`);
  const c = b?.claims.find((x) => x.id === id);
  if (!b || !c) notFound();
  const f = c.fields;
  const category = f && (await getCategories()).find((x) => x.key === f.categoryKey)?.nameFa;
  const count = (p: ClaimPhotoPurpose) => c.photos.filter((x) => x.purpose === p).length;
  const facts = f
    ? [
        ['نوع مکان', category],
        ['نشانی', f.address],
        ['تلفن', f.phone && toPersianDigits(f.phone)],
        ['ساعت کار', f.openingHours && openingHoursFa(f.openingHours)?.join('، ')],
      ]
    : [];
  const missing =
    c.status === 'pending' && (c.proof === 'sign' || c.proof === 'licence') && !count('evidence')
      ? CLAIM_PROOF_FA[c.proof]
      : null;
  return (
    <Page title={c.placeName}>
      <p className="text-lg text-dust" data-testid="claim-status">
        {c.dispute ? 'اعتراض' : CLAIM_KIND_FA[c.kind]}، {CLAIM_STATUS_FA[c.status]}
      </p>
      {missing && <Note>هنوز {missing} را نفرستاده‌ای. بدون آن درخواست تأیید نمی‌شود.</Note>}
      {c.status === 'pending' && <p>نتیجه را پیامک هم می‌کنیم.</p>}
      {c.reason && <Note>دلیل: {c.reason}</Note>}
      {c.status === 'approved' && c.placeId && b.places.some((p) => p.id === c.placeId) && (
        <p>
          <Link href={`/business/places/${c.placeId}`} className="text-go underline">
            رفتن به صفحه‌ی مکان
          </Link>
        </p>
      )}
      {facts.length > 0 && (
        <dl className="divide-y divide-edge border-y border-edge">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[6rem_1fr] gap-4 py-3">
              <dt className="text-dust">{label}</dt>
              <dd>{value || <span className="text-dust">ننوشته‌ای</span>}</dd>
            </div>
          ))}
        </dl>
      )}
      {c.evidence && <p className="whitespace-pre-line">{c.evidence}</p>}
      {c.status === 'pending' && mayAsk(b) && (
        <>
          <section aria-labelledby="photos" className="space-y-3">
            <h2 id="photos" className="text-xl font-bold">
              عکس‌ها
            </h2>
            <p data-testid="photo-count">
              {formatNumberFa(count('evidence'))} عکس مدرک، {formatNumberFa(count('place'))} عکس
              مکان
            </p>
            <p className="text-dust">
              عکس مدرک را فقط همکارهای ما می‌بینند و بعد از بررسی پاک می‌شود.
            </p>
            {c.photos.length < MAX_CLAIM_PHOTOS && (
              <ClaimPhotoForm id={c.id} evidence={c.kind !== 'edit'} />
            )}
          </section>
          <WithdrawClaim id={c.id} />
        </>
      )}
    </Page>
  );
}
