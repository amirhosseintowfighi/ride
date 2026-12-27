import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'کسب‌وکار من',
  robots: { index: false, follow: false },
};
export default function BusinessLayout({ children }: { children: ReactNode }) {
  return children;
}
