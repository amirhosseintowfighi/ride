import Link from 'next/link';
import { button, Page } from '@/components/ui';

export const metadata = { title: 'پیدا نشد' };

export default function NotFound() {
  return (
    <Page title="این صفحه پیدا نشد" motif art="noRoutes">
      <p>شاید نشانی اشتباه است، یا چیزی که اینجا بود برداشته شده.</p>
      <Link className={button.main} href="/search">
        جست‌وجوی مکان و مسیر
      </Link>
    </Page>
  );
}
