import Link from 'next/link';
import { Page } from '@/components/ui';

export const metadata = { title: 'پیدا نشد' };

export default function NotFound() {
  return (
    <Page title="این صفحه پیدا نشد">
      <p>شاید نشانی اشتباه است، یا چیزی که اینجا بود برداشته شده.</p>
      <p>
        <Link className="font-bold text-go underline" href="/search">
          جست‌وجوی مکان و مسیر
        </Link>
      </p>
    </Page>
  );
}
