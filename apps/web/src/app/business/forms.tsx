'use client';
import {
  CLAIM_PROOF_FA,
  claimProofSchema,
  readHours,
  WEEK_FA,
  type BusinessReviews,
  type ClaimProof,
  type LatLon,
  type PlaceCategory,
} from '@ride/shared';
import type { Basemap } from '@ride/webmap';
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from 'react';
import { PointMap } from '@/components/PointMap';
import { PointSearch } from '@/components/PointSearch';
import { button, input, Note, Problem } from '@/components/ui';
import {
  claimAction,
  claimPhotoAction,
  replyAction,
  saveBusinessAction,
  withdrawClaimAction,
  type Sent,
} from './actions';

/** `action={…}` empties the form after every answer; here what was typed stays after a mistake. */
export function useSend(action: (form: FormData) => Promise<Sent>) {
  const [state, run, pending] = useActionState<Sent, FormData>((_, form) => action(form), null);
  return {
    error: state && 'error' in state ? state.error : null,
    code: state && 'error' in state ? state.code : undefined,
    done: !!state && 'ok' in state && !pending,
    pending,
    onSubmit: (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const by = (e.nativeEvent as SubmitEvent).submitter;
      const form = new FormData(e.currentTarget, by);
      startTransition(() => run(form));
    },
  };
}

export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
const area = `${input} min-h-28 py-3`;

export function BusinessForm({ now }: { now?: { name: string; contactPhone: string } }) {
  const { error, pending, onSubmit } = useSend(saveBusinessAction);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Labelled label="نام کسب‌وکار">
        <input name="name" required maxLength={80} defaultValue={now?.name} className={input} />
      </Labelled>
      <Labelled label="شماره‌ی تماس (فقط برای خودمان)">
        <input
          name="contactPhone"
          type="tel"
          dir="ltr"
          required
          maxLength={20}
          defaultValue={now?.contactPhone}
          className={input}
        />
      </Labelled>
      <Problem>{error}</Problem>
      <button type="submit" disabled={pending} className={button.main}>
        {now ? 'ذخیره و فرستادن دوباره' : 'ثبت کسب‌وکار'}
      </button>
    </form>
  );
}

const PROOF_HINT: Record<ClaimProof, string> = {
  phone: 'شماره‌ای که مردم برای این مکان دارند. شاید به آن زنگ بزنیم.',
  sign: 'نام مکان روی تابلو خوانده شود. عکس را در قدم بعد می‌فرستی.',
  licence: 'فقط همکارهای ما می‌بینند و بعد از بررسی پاک می‌شود. عکس را در قدم بعد می‌فرستی.',
};

/** how we know that the place is theirs */
function Proof() {
  const [kind, setKind] = useState<ClaimProof | null>(null);
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="font-medium">از کجا بدانیم این مکان مال توست؟</legend>
        {claimProofSchema.options.map((k) => (
          <label
            key={k}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-control border border-control-line px-4 py-2 has-checked:border-accent has-checked:ring-1 has-checked:ring-accent"
          >
            <input
              type="radio"
              name="proof"
              value={k}
              required
              checked={kind === k}
              onChange={() => setKind(k)}
              className="size-6 shrink-0 accent-accent"
            />
            <span>
              <span className="block font-bold">{CLAIM_PROOF_FA[k]}</span>
              <span className="text-muted">{PROOF_HINT[k]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {kind === 'phone' && (
        <Labelled label="شماره‌ی تلفن برای بررسی">
          <input
            name="proofNumber"
            type="tel"
            dir="ltr"
            required
            maxLength={20}
            className={input}
          />
        </Labelled>
      )}
      <Labelled label="توضیح (اختیاری)">
        <textarea name="evidence" maxLength={1000} className={area} />
      </Labelled>
    </>
  );
}

export function ExistingClaimForm({ placeId }: { placeId: string }) {
  const { error, code, pending, onSubmit } = useSend(
    claimAction.bind(null, { kind: 'existing', placeId }),
  );
  const disputed = code === 'place_disputed';
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Proof />
      <Problem>{error}</Problem>
      <button
        type="submit"
        name="dispute"
        value={disputed ? 'yes' : 'no'}
        disabled={pending}
        className={button.main}
      >
        {disputed ? 'فرستادن اعتراض' : 'فرستادن درخواست'}
      </button>
    </form>
  );
}

export interface PlaceNow extends LatLon {
  id: string;
  categoryKey: string;
  name: string;
  address: string | null;
  phone: string | null;
  openingHours: string | null;
}

/** A new place (`now` missing) or a change to an own one. */
export function PlaceForm({
  now,
  categories,
  basemaps,
}: {
  now?: PlaceNow;
  categories: PlaceCategory[];
  basemaps: Basemap[];
}) {
  const { error, pending, onSubmit } = useSend(
    claimAction.bind(null, now ? { kind: 'edit', placeId: now.id } : { kind: 'new' }),
  );
  const [points, setPoints] = useState<LatLon[]>(now ? [{ lat: now.lat, lon: now.lon }] : []);
  const put = (p: LatLon) => setPoints([p]);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Labelled label="نام مکان">
        <input name="name" required maxLength={120} defaultValue={now?.name} className={input} />
      </Labelled>
      <Labelled label="نوع مکان">
        <select name="categoryKey" required defaultValue={now?.categoryKey ?? ''} className={input}>
          <option value="" disabled>
            انتخاب کن
          </option>
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.nameFa}
            </option>
          ))}
        </select>
      </Labelled>
      <fieldset className="space-y-3">
        <legend className="font-medium">جای مکان</legend>
        <PointSearch label="شهر یا روستا" onPick={put} />
        <p className="text-muted">نقشه را نزدیک کن و درست روی در ورودی بزن.</p>
        <PointMap points={points} basemaps={basemaps} onTap={put} label="جای مکان روی نقشه" />
        <input type="hidden" name="lat" value={points[0]?.lat ?? ''} />
        <input type="hidden" name="lon" value={points[0]?.lon ?? ''} />
      </fieldset>
      <Labelled label="نشانی">
        <input name="address" maxLength={300} defaultValue={now?.address ?? ''} className={input} />
      </Labelled>
      <Labelled label="تلفن مکان (همه می‌بینند)">
        <input
          name="phone"
          type="tel"
          dir="ltr"
          maxLength={20}
          defaultValue={now?.phone ?? ''}
          className={input}
        />
      </Labelled>
      <Hours now={now?.openingHours ?? null} />
      {now ? (
        <Labelled label="توضیح برای بررسی (اختیاری)">
          <textarea name="evidence" maxLength={1000} className={area} />
        </Labelled>
      ) : (
        <Proof />
      )}
      <Problem>{error}</Problem>
      <button type="submit" disabled={pending} className={button.main}>
        {now ? 'فرستادن تغییر برای بررسی' : 'فرستادن درخواست'}
      </button>
    </form>
  );
}

function Hours({ now }: { now: string | null }) {
  const simple = now ? readHours(now) : null;
  const first = !now ? 'none' : now === '24/7' ? 'always' : simple ? 'some' : 'keep';
  const [kind, setKind] = useState(first);
  return (
    <fieldset className="space-y-3">
      <Labelled label="ساعت کار">
        <select
          name="hours"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className={input}
        >
          {first === 'keep' && <option value="keep">همین که هست</option>}
          <option value="none">نمی‌نویسم</option>
          <option value="always">شبانه‌روزی</option>
          <option value="some">روز و ساعت مشخص</option>
        </select>
      </Labelled>
      {kind === 'keep' && <input type="hidden" name="hoursNow" value={now!} />}
      {kind === 'some' && (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-1" role="group" aria-label="روزهای باز">
            {WEEK_FA.map(([day, name]) => (
              <label key={day} className="flex min-h-12 items-center gap-2">
                <input
                  type="checkbox"
                  name="days"
                  value={day}
                  defaultChecked={simple ? simple.days.includes(day) : day !== 'Fr'}
                  className="size-6 accent-accent"
                />
                {name}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Labelled label="از ساعت">
              <input name="from" type="time" defaultValue={simple?.from} className={input} />
            </Labelled>
            <Labelled label="تا ساعت">
              <input name="to" type="time" defaultValue={simple?.to} className={input} />
            </Labelled>
          </div>
        </>
      )}
    </fieldset>
  );
}

export function ClaimPhotoForm({ id, evidence }: { id: string; evidence: boolean }) {
  const { error, done, pending, onSubmit } = useSend(claimPhotoAction.bind(null, id));
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Labelled label="این عکس چیست؟">
        <select name="purpose" defaultValue={evidence ? 'evidence' : 'place'} className={input}>
          <option value="evidence">مدرک، فقط برای بررسی</option>
          <option value="place">عکس مکان، برای صفحه‌اش</option>
        </select>
      </Labelled>
      <Labelled label="فایل عکس">
        <input
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          className={`${input} py-3`}
        />
      </Labelled>
      <Problem>{error}</Problem>
      {done && (
        <Note kind="done" role="status">
          عکس اضافه شد.
        </Note>
      )}
      <button type="submit" disabled={pending} className={button.other}>
        {pending ? 'در حال فرستادن…' : 'اضافه کردن عکس'}
      </button>
    </form>
  );
}

export function WithdrawClaim({ id }: { id: string }) {
  const { error, pending, onSubmit } = useSend(() => withdrawClaimAction(id));
  return (
    <form onSubmit={onSubmit}>
      <Problem>{error}</Problem>
      <button type="submit" disabled={pending} className={button.quiet}>
        پس گرفتن درخواست
      </button>
    </form>
  );
}

const REPLY_STATE = {
  pending: 'پاسخت منتظر بررسی است.',
  approved: 'پاسخت زیر این نظر دیده می‌شود. اگر عوضش کنی، دوباره بررسی می‌شود.',
  rejected: 'پاسخت تأیید نشد.',
};
export function ReplyForm({
  placeId,
  review,
}: {
  placeId: string;
  review: BusinessReviews[number];
}) {
  const own = review.ownReply;
  const { error, pending, onSubmit } = useSend(
    replyAction.bind(null, { placeId, reviewId: review.id }),
  );
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      {own && (
        <p data-testid="reply-state">
          {REPLY_STATE[own.moderation]} {own.rejectReason && `دلیل: ${own.rejectReason}`}
        </p>
      )}
      <Labelled label="پاسخ تو">
        <textarea
          name="text"
          maxLength={500}
          defaultValue={own?.text}
          className={`${input} min-h-20 py-3`}
        />
      </Labelled>
      <Problem>{error}</Problem>
      <div className="flex flex-wrap gap-4">
        <button type="submit" disabled={pending} className={button.quiet}>
          {own ? 'فرستادن پاسخ تازه' : 'فرستادن پاسخ'}
        </button>
        {own && (
          <button
            type="submit"
            name="intent"
            value="delete"
            disabled={pending}
            className={button.quietDanger}
          >
            حذف پاسخ
          </button>
        )}
      </div>
    </form>
  );
}
