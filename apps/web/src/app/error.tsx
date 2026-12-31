'use client';
import { button, Page } from '@/components/ui';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Page title="صفحه باز نشد" motif art="broken">
      <p>سرور رکاب جواب نداد. اینترنت را ببین و دوباره امتحان کن.</p>
      <button type="button" onClick={reset} className={button.main}>
        دوباره امتحان کن
      </button>
    </Page>
  );
}
