'use client';
import {
  addDays,
  formatJalaliDate,
  formatNumberFa,
  MAX_DAYS_AHEAD,
  type SponsorshipPackage,
} from '@ride/shared';
import Link from 'next/link';
import { useState } from 'react';
import { button, input, Problem, SponsoredMark } from '@/components/ui';
import { Labelled, useSend } from '../forms';
import { toman } from './labels';
import {
  deleteDraftAction,
  draftAction,
  ownerAction,
  payAction,
  sampleBankAction,
} from './actions';

export function DraftForm({
  places,
  placeId,
  packages,
  creditOf = null,
  today,
}: {
  places: { id: string; name: string }[];
  placeId: string | undefined;
  packages?: SponsorshipPackage[];
  creditOf?: string | null;
  today: string;
}) {
  const { error, pending, onSubmit } = useSend(draftAction.bind(null, creditOf));
  const [label, setLabel] = useState('');
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Labelled label="مکان">
        <select name="placeId" required defaultValue={placeId} className={input}>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Labelled>
      {packages && (
        <>
          <fieldset className="space-y-2">
            <legend className="font-medium">بسته</legend>
            {packages.map((p, i) => (
              <label
                key={p.id}
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-control border border-control-line px-4 py-2 has-checked:border-accent has-checked:ring-1 has-checked:ring-accent"
              >
                <input
                  type="radio"
                  name="packageId"
                  value={p.id}
                  defaultChecked={i === 0}
                  className="size-6 accent-accent"
                />
                <span>
                  <span className="block font-bold">{p.name}</span>
                  <span className="text-muted">
                    {formatNumberFa(p.days)} روز، {toman(p.priceToman)}
                    {p.launch && ' (قیمت شروع)'}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-muted">هر بسته برای یک مکان است و خودکار تمدید نمی‌شود.</p>
        </>
      )}
      <Labelled label="متن کنار نشان">
        <input
          name="label"
          required
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="مثلاً: صبحانه از ۶ صبح"
          className={input}
        />
      </Labelled>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-muted">این‌طور دیده می‌شود:</span>
        <SponsoredMark label={label || 'متن تو'} />
      </div>
      <Labelled label="روز شروع">
        <select name="startsOn" defaultValue={today} className={input}>
          {Array.from({ length: MAX_DAYS_AHEAD + 1 }, (_, i) => addDays(today, i)).map((d, i) => (
            <option key={d} value={d}>
              {i === 0 ? 'امروز' : formatJalaliDate(new Date(d))}
            </option>
          ))}
        </select>
      </Labelled>
      <Problem>{error}</Problem>
      <button type="submit" disabled={pending} className={button.main}>
        {creditOf ? 'فرستادن برای بررسی' : 'ادامه'}
      </button>
    </form>
  );
}

export function DraftButtons({ id, mayPay }: { id: string; mayPay: boolean }) {
  const pay = useSend(() => payAction(id));
  const drop = useSend(() => deleteDraftAction(id));
  return (
    <div className="space-y-3">
      <Problem>{pay.error ?? drop.error}</Problem>
      {mayPay && (
        <form onSubmit={pay.onSubmit}>
          <button type="submit" disabled={pay.pending} className={button.main}>
            رفتن به پرداخت
          </button>
          <p className="mt-2 text-muted">
            با پرداخت،{' '}
            <Link href="/terms" className="link">
              شرایط خرید
            </Link>{' '}
            را می‌پذیری.
          </p>
        </form>
      )}
      <form onSubmit={drop.onSubmit}>
        <button type="submit" disabled={drop.pending} className={button.quiet}>
          پاک کردن پیش‌نویس
        </button>
      </form>
    </div>
  );
}

export function OwnerButtons({
  id,
  mayPause,
  mayResume,
  daysKept,
}: {
  id: string;
  mayPause: boolean;
  mayResume: boolean;
  daysKept: string;
}) {
  const go = useSend(() => ownerAction(id, mayResume ? 'resume' : 'pause'));
  const stop = useSend(() => ownerAction(id, 'stop'));
  return (
    <div className="space-y-3" data-testid="owner-buttons">
      <Problem>{go.error ?? stop.error}</Problem>
      {(mayPause || mayResume) && (
        <form onSubmit={go.onSubmit}>
          <button type="submit" disabled={go.pending} className={button.other}>
            {mayResume ? 'ادامه دادن' : 'توقف موقت'}
          </button>
        </form>
      )}
      <details>
        <summary className="link flex min-h-12 items-center px-2 font-medium">
          پایان دادن به کمپین
        </summary>
        <form onSubmit={stop.onSubmit} className="space-y-3 pt-2">
          <p>پول برنمی‌گردد. {daysKept}</p>
          <button type="submit" disabled={stop.pending} className={button.other}>
            پایان بده
          </button>
        </form>
      </details>
    </div>
  );
}

export function SampleBank({ paymentId }: { paymentId: string }) {
  const { error, pending, onSubmit } = useSend(sampleBankAction.bind(null, paymentId));
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Problem>{error}</Problem>
      <button type="submit" name="Status" value="OK" disabled={pending} className={button.main}>
        فرض کن پرداخت شد
      </button>
      <button type="submit" name="Status" value="NOK" disabled={pending} className={button.other}>
        انصراف
      </button>
    </form>
  );
}
