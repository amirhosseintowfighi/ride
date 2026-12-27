import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Page } from '@/components/ui';

export const metadata: Metadata = {
  title: 'شرایط خرید نشان سپانسری',
  description: 'بسته‌ها، بررسی، برگشت پول و روزهای مانده در نشان سپانسری رکاب.',
};

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-xl font-bold">{title}</h2>
    {children}
  </section>
);

export default function TermsPage() {
  return (
    <Page title="شرایط خرید نشان سپانسری">
      <Part title="چه می‌خری">
        <p>
          نشان «سپانسری» و یک جمله‌ی کوتاه از تو، کنار یک مکان و برای چند روز. جای مکان در فهرست،
          امتیاز، نظرها و «تأییدشده» با پول عوض نمی‌شود. اگر سپانسرهای یک فهرست زیاد باشند، نشان
          نوبتی دیده می‌شود.
        </p>
        <p>هر مکان در هر زمان یک بسته دارد. بسته خودکار تمدید نمی‌شود.</p>
        <p>قیمت‌های «شروع» ممکن است بعداً عوض شوند. قیمت بسته‌ای که خریده‌ای عوض نمی‌شود.</p>
      </Part>
      <Part title="بررسی">
        <p>
          بعد از پرداخت، همکارهای ما کمپین را بررسی می‌کنند. اگر بررسی از روز شروع بگذرد، روزهایت کم
          نمی‌شود.
        </p>
      </Part>
      <Part title="برگشت پول">
        <ul className="list-disc space-y-2 ps-6">
          <li>
            <strong>اگر پیش از شروع ردش کنیم،</strong> همه‌ی پول خودکار برمی‌گردد.
          </li>
          <li>
            <strong>اگر خودت زودتر متوقفش کنی یا پایانش بدهی،</strong> پول برنمی‌گردد. روزهای مانده
            می‌ماند: یا همان کمپین را ادامه می‌دهی، یا با آن‌ها یک کمپین دیگر می‌سازی. روزی که شروع
            شده، استفاده‌شده حساب می‌شود.
          </li>
          <li>
            <strong>اگر به خاطر زیر پا گذاشتن قواعد پایانش بدهیم،</strong> پول و روزهای مانده
            برنمی‌گردد. دلیلش را در صفحه‌ی کمپین می‌نویسیم.
          </li>
        </ul>
      </Part>
      <Part title="قواعد">
        <ul className="list-disc space-y-2 ps-6">
          <li>جمله‌ی کنار نشان باید درست باشد و درباره‌ی همان مکان.</li>
          <li>مکان باید باز باشد و تلفنش جواب بدهد.</li>
          <li>بیمارستان و درمانگاه سپانسری نمی‌شود.</li>
        </ul>
      </Part>
      <p>
        <Link href="/business/sponsorship" className="text-go underline">
          نشان سپانسری
        </Link>
      </p>
    </Page>
  );
}
