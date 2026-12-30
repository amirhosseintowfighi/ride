import type { Metadata } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import type { ReactNode } from 'react';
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
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3"
        >
          رفتن به متن صفحه
        </a>
        <header className="border-b-4 border-line bg-sign text-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center px-4">
            <Link href="/" className="me-auto py-3 text-2xl font-extrabold">
              رکاب
            </Link>
            <nav aria-label="بخش‌ها" className="flex">
              {NAV.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="flex min-h-12 items-center rounded px-2 font-medium hover:bg-sign-deep sm:px-3"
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
        <footer className="border-t border-edge bg-verge text-sm text-dust">
          <div className="mx-auto max-w-5xl space-y-1 px-4 py-6">
            <p>
              رکاب رایگان است. هزینه‌اش از تبلیغ و مکان‌های سپانسری می‌آید که همیشه برچسب دارند.{' '}
              {/* not on a line of its own: that would make the map smaller on every phone */}
              <Link className="underline" href="/terms">
                شرایط سپانسری
              </Link>
            </p>
            <p>
              تعمیرگاه، اقامتگاه یا رستوران داری؟{' '}
              <Link className="underline" href="/business">
                کسب‌وکارت را ثبت کن
              </Link>
            </p>
            <p>
              داده‌ی نقشه: ©{' '}
              <a className="underline" href="https://www.openstreetmap.org/copyright">
                مشارکت‌کنندگان OpenStreetMap
              </a>
              ، مجوز ODbL
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
