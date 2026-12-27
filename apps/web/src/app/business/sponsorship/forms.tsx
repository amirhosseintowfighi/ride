'use client';
import {
  addDays,
  formatJalaliDate,
  formatNumberFa,
  MAX_DAYS_AHEAD,
  type SponsorshipPackage,
} from '@ride/shared';
import { useState } from 'react';
import { button, input, Problem, SponsoredMark } from '@/components/ui';
import { Labelled, useSend } from '../forms';
import { toman } from './labels';
import { deleteDraftAction, draftAction, payAction, sampleBankAction } from './actions';

export function DraftForm({
  places,
  placeId,
  packages,
  today,
}: {
  places: { id: string; name: string }[];
  placeId: string | undefined;
  packages: SponsorshipPackage[];
  today: string;
}) {
  const { error, pending, onSubmit } = useSend(draftAction);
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
      <fieldset className="space-y-2">
        <legend className="font-medium">بسته</legend>
        {packages.map((p, i) => (
          <label
            key={p.id}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 border-edge px-4 py-2 has-checked:border-sign"
          >
            <input
              type="radio"
              name="packageId"
              value={p.id}
              defaultChecked={i === 0}
              className="size-6 accent-sign"
            />
            <span>
              <span className="block font-bold">{p.name}</span>
              <span className="text-dust">
                {formatNumberFa(p.days)} روز، {toman(p.priceToman)}
                {p.launch && ' (قیمت شروع)'}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-dust">هر بسته برای یک مکان است و خودکار تمدید نمی‌شود.</p>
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
        <span className="text-dust">این‌طور دیده می‌شود:</span>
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
        ادامه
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
