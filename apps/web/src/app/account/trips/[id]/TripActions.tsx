'use client';
import { useActionState, useState } from 'react';
import { button, input, Problem } from '@/components/ui';
import { deleteTripAction, shareTripAction, type Outcome } from '../../actions';

export function ShareTrip({ id, url }: { id: string; url: string | null }) {
  const [state, act, pending] = useActionState<Outcome>(
    () => shareTripAction(id, url === null),
    null,
  );
  const [copied, setCopied] = useState(false);
  return (
    <section aria-labelledby="share" className="space-y-3 border-t border-edge pt-4">
      <h2 id="share" className="text-xl font-bold">
        فرستادن برای هم‌سفرها
      </h2>
      <p>هر کس پیوند را داشته باشد مسیر را می‌بیند، نه نام و موتور تو و نه روز سفر.</p>
      <Problem>{state?.error}</Problem>
      {url && (
        <>
          <input
            readOnly
            dir="ltr"
            value={url}
            aria-label="پیوند سفر"
            className={input}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button
            type="button"
            className={button.main}
            onClick={() =>
              void navigator.clipboard?.writeText(url).then(
                () => setCopied(true),
                () => {}, // the address is in the box, to be copied by hand
              )
            }
          >
            {copied ? 'کپی شد' : 'کپی پیوند'}
          </button>
        </>
      )}
      <form action={act}>
        <button type="submit" disabled={pending} className={url ? button.quiet : button.other}>
          {url ? 'باطل کردن پیوند' : 'ساختن پیوند'}
        </button>
      </form>
    </section>
  );
}

export function DeleteTrip({ id }: { id: string }) {
  const [state, act, pending] = useActionState<Outcome>(() => deleteTripAction(id), null);
  return (
    <details className="border-t border-edge pt-2">
      <summary className="min-h-12 cursor-pointer content-center text-red-700">حذف این سفر</summary>
      <form action={act} className="space-y-3 pb-4">
        <p>سفر از حساب پاک می‌شود و پیوندش هم از کار می‌افتد. برگشت ندارد.</p>
        <Problem>{state?.error}</Problem>
        <button
          type="submit"
          disabled={pending}
          className="min-h-14 w-full rounded-lg bg-red-700 px-6 text-lg font-bold text-white"
        >
          حذف برای همیشه
        </button>
      </form>
    </details>
  );
}
