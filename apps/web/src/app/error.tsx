'use client';
import { Page } from '@/components/ui';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Page title="صفحه باز نشد">
      <p>سرور رکاب جواب نداد. اینترنت را ببین و دوباره امتحان کن.</p>
      <button
        type="button"
        onClick={reset}
        className="min-h-12 rounded-lg bg-go px-5 font-bold text-white"
      >
        دوباره امتحان کن
      </button>
    </Page>
  );
}
