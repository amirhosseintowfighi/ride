import type { Metadata } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Body } from '@/components/Body';
import { SITE_URL } from '@/lib/config';
import './globals.css';

const vazirmatn = localFont({
  src: '../fonts/Vazirmatn-Variable.woff2',
  variable: '--font-vazirmatn',
  weight: '100 900',
  display: 'swap',
});

const DESCRIPTION =
  'نقشه، مسیرهای پیشنهادی و جاهای به‌دردبخور برای سفر با موتور در ایران: پمپ‌بنزین، تعمیرگاه، اقامتگاه و دیدنی‌ها.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'رکاب، سفر با موتور در ایران', template: '%s | رکاب' },
  description: DESCRIPTION,
  openGraph: { siteName: 'رکاب', locale: 'fa_IR', type: 'website', description: DESCRIPTION },
};

const NAV = [
  ['/map', 'نقشه'],
  ['/routes', 'مسیرها'],
  ['/plan', 'سفر تازه'],
  ['/account', 'حساب من'],
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <Body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3"
        >
          رفتن به متن صفحه
        </a>
        <header className="relative z-20 border-b border-line bg-surface group-data-[page=home]/body:border-0 group-data-[page=home]/body:bg-transparent group-data-[page=home]/body:p-2 group-data-[page=map]/body:absolute group-data-[page=map]/body:inset-x-0 group-data-[page=map]/body:border-0 group-data-[page=map]/body:bg-transparent group-data-[page=map]/body:p-2">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center px-4 group-data-[page=home]/body:glass group-data-[page=map]/body:glass-map">
            <Link href="/" className="me-auto flex min-h-12 items-center text-h2">
              رکاب
            </Link>
            <nav aria-label="بخش‌ها" className="flex">
              {NAV.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="ui-press flex min-h-12 items-center rounded-control px-2 font-medium transition-colors hover:underline underline-offset-4 sm:px-3"
                >
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
        <footer className="border-t border-line bg-surface text-caption text-muted">
          <div className="mx-auto max-w-6xl space-y-1 px-4 py-6">
            <p>
              رکاب رایگان است. هزینه‌اش از تبلیغ و مکان‌های سپانسری می‌آید که همیشه برچسب دارند.{' '}
              {/* not on a line of its own: that would make the map smaller on every phone */}
              <Link className="text-ink underline underline-offset-4" href="/terms">
                شرایط سپانسری
              </Link>
            </p>
            <p>
              تعمیرگاه، اقامتگاه یا رستوران داری؟{' '}
              <Link className="text-ink underline underline-offset-4" href="/business">
                کسب‌وکارت را ثبت کن
              </Link>
            </p>
            <p>
              داده‌ی نقشه: ©{' '}
              <a
                className="text-ink underline underline-offset-4"
                href="https://www.openstreetmap.org/copyright"
              >
                مشارکت‌کنندگان OpenStreetMap
              </a>
              ، مجوز ODbL
            </p>
          </div>
        </footer>
      </Body>
    </html>
  );
}
