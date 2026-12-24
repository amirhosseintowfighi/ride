import Link from 'next/link';

/** `href` without the page number, e.g. "/users?q=x" */
export function Pager({
  href,
  page,
  pageSize,
  total,
}: {
  href: string;
  page: number;
  pageSize: number;
  total: number;
}) {
  const to = (n: number) => `${href}${href.includes('?') ? '&' : '?'}page=${n}`;
  return (
    <nav className="mt-4 flex gap-4 text-sm" aria-label="صفحه‌ها">
      {page > 1 && <Link href={to(page - 1)}>قبلی</Link>}
      {page * pageSize < total && <Link href={to(page + 1)}>بعدی</Link>}
    </nav>
  );
}
