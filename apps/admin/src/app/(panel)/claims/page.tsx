import {
  BUSINESS_STATUS_FA,
  CLAIM_KIND_FA,
  CLAIM_PROOF_FA,
  formatJalaliDate,
  formatNumberFa,
  toPersianDigits,
  type AdminClaim,
  type Me,
  type PlaceCategory,
} from '@ride/shared';
import Link from 'next/link';
import { Decide } from '@/components/Decide';
import { Queue, queueParams, type QueueParams } from '@/components/Queue';
import { apiForRender, canReviewBusiness } from '@/lib/session';
import { decideAction } from '../businessActions';
import { MODERATION_FA } from '../places/fields';

export default async function ClaimsPage({ searchParams }: { searchParams: QueueParams }) {
  const { state, n } = await queueParams(searchParams, MODERATION_FA);
  const here = `/claims?state=${state}&page=${n}`;
  if (!canReviewBusiness(await apiForRender<Me>('/me', here)))
    return <p>فقط ویراستارها درخواست‌ها را می‌بینند.</p>;
  const [page, categories] = await Promise.all([
    apiForRender<{ items: AdminClaim[]; total: number; pageSize: number }>(
      `/admin/place-claims?status=${state}&page=${n}`,
      here,
    ),
    apiForRender<PlaceCategory[]>('/place-categories', here),
  ]);
  const nameOf = (key?: string) => categories.find((c) => c.key === key)?.nameFa ?? key;
  return (
    <Queue title="درخواست‌های مکان" path="/claims" states={MODERATION_FA} {...{ state, n, page }}>
      {page.items.map((c) => (
        <Claim key={`${c.id}-${c.version}`} claim={c} nameOf={nameOf} />
      ))}
    </Queue>
  );
}

const PLACE_NUMBER_FA = {
  same: 'همان شماره‌ای است که برای مکان داریم',
  different: 'با شماره‌ای که برای مکان داریم فرق دارد',
  none: 'برای این مکان شماره‌ای نداریم',
} as const;
function PhoneCheck({ check }: { check: NonNullable<AdminClaim['phoneCheck']> }) {
  return (
    <>
      ، <bdi dir="ltr">{toPersianDigits(check.number)}</bdi>: {PLACE_NUMBER_FA[check.place]}
      {check.signedIn
        ? ' و با همین شماره وارد شده‌اند.'
        : '. با این شماره وارد نشده‌اند و شماره‌ی مکان را همه می‌بینند، پس زنگ بزن.'}
    </>
  );
}

const ROWS = [
  ['name', 'نام'],
  ['category', 'دسته'],
  ['at', 'مختصات'],
  ['address', 'نشانی'],
  ['phone', 'تلفن'],
  ['openingHours', 'ساعت کار'],
] as const;

function Claim({
  claim: c,
  nameOf,
}: {
  claim: AdminClaim;
  nameOf: (key?: string) => string | undefined;
}) {
  const open = c.status === 'pending';
  const flat = (f: AdminClaim['current']) =>
    f && {
      ...f,
      category: nameOf(f.categoryKey),
      at: `${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}`,
    };
  const now = flat(c.current);
  const asked = flat(c.fields);
  return (
    <li
      data-testid="claim"
      className="space-y-3 rounded-md border border-zinc-200 bg-white p-3 text-sm"
    >
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {c.placeId ? (
          <Link
            href={`/places/${c.placeId}`}
            className="font-semibold text-orange-800 hover:underline"
          >
            {c.placeName}
          </Link>
        ) : (
          <span className="font-semibold">{c.placeName}</span>
        )}
        <span>{CLAIM_KIND_FA[c.kind]}</span>
        {c.dispute && <span className="font-semibold text-red-700">اعتراض</span>}
        <span className="text-zinc-500">{formatJalaliDate(new Date(c.createdAt))}</span>
      </p>
      <p>
        کسب‌وکار: {c.business.name}، <bdi dir="ltr">{toPersianDigits(c.business.contactPhone)}</bdi>
        ،{' '}
        <Link
          href={`/businesses?state=${c.business.status}`}
          className="text-orange-800 hover:underline"
        >
          {BUSINESS_STATUS_FA[c.business.status]}
        </Link>
      </p>
      {open && c.heldBy && (
        <p className="font-semibold text-red-700">
          این مکان الان به نام «{c.heldBy}» است.
          {c.dispute && ' اگر تأیید کنی، از آن گرفته می‌شود و نشان سپانسری‌اش دیده نمی‌شود.'}
        </p>
      )}
      {open && c.rivals > 0 && (
        <p className="font-semibold text-red-700">
          {formatNumberFa(c.rivals)} درخواست دیگر برای همین مکان باز است. همه را با هم ببین.
        </p>
      )}
      {c.proof && (
        <p data-testid="proof">
          <span className="text-zinc-500">مدرک: </span>
          {CLAIM_PROOF_FA[c.proof]}
          {c.phoneCheck && <PhoneCheck check={c.phoneCheck} />}
          {open &&
            c.proof !== 'phone' &&
            !c.photos.some((p) => p.purpose === 'evidence') &&
            '، هنوز نیامده'}
        </p>
      )}
      <table className="w-full max-w-2xl text-start">
        <thead className="text-zinc-500">
          <tr>
            <td />
            {now && <th className="p-1 text-start font-normal">الان</th>}
            {asked && <th className="p-1 text-start font-normal">درخواست</th>}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([key, label]) => {
            const changed = !!now && !!asked && now[key] !== asked[key];
            const ltr = key === 'at' || key === 'openingHours' || key === 'phone';
            return (
              <tr key={key}>
                <th className="w-24 p-1 text-start font-normal text-zinc-500">{label}</th>
                {now && (
                  <td className="p-1">
                    <bdi dir={ltr ? 'ltr' : undefined}>{now[key] ?? '—'}</bdi>
                  </td>
                )}
                {asked && (
                  <td className={changed ? 'bg-amber-100 p-1 font-semibold' : 'p-1'}>
                    <bdi dir={ltr ? 'ltr' : undefined}>{asked[key] ?? '—'}</bdi>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {c.nearby.length > 0 && (
        <p>
          تا ۲۰۰ متری همین‌جا داریم:
          {c.nearby.map((p) => (
            <Link
              key={p.id}
              href={`/places/${p.id}`}
              className="ms-3 text-orange-800 hover:underline"
            >
              {p.name} ({formatNumberFa(p.distanceM)} متر)
            </Link>
          ))}
        </p>
      )}
      {c.evidence && (
        <p className="whitespace-pre-wrap">
          <span className="text-zinc-500">توضیح: </span>
          {c.evidence}
        </p>
      )}
      {c.photos.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {c.photos.map((p) => {
            const label = p.purpose === 'evidence' ? 'مدرک' : 'عکس مکان';
            return (
              <li key={p.id}>
                <a href={`/claim-photos/${p.id}`} target="_blank" rel="noreferrer">
                  <img
                    src={`/claim-photos/${p.id}`}
                    alt={label}
                    className="h-40 rounded object-contain"
                  />
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {c.reason && <p className="text-red-700">دلیل رد: {c.reason}</p>}
      {open && (
        <Decide
          action={decideAction.bind(null, { kind: 'claim', id: c.id, version: c.version })}
          about={c.placeName}
          yes={{ value: 'approved', label: 'تأیید' }}
          no={{ value: 'rejected', label: 'رد' }}
        />
      )}
    </li>
  );
}
