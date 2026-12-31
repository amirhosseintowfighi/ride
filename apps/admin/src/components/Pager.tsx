import { Icon } from '@ride/ui/web';
import type { ReactNode } from 'react';
import { LinkButton } from './ui';

/** `href` without the page number, e.g. "/users?q=x" */
export function Pager({
  href,
  page,
  pageSize,
  total,
  children,
}: {
  href: string;
  page: number;
  pageSize: number;
  total: number;
  /** in words where one is */
  children?: ReactNode;
}) {
  const to = (n: number) => `${href}${href.includes('?') ? '&' : '?'}page=${n}`;
  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label="صفحه‌ها">
      {children && <span className="me-auto text-muted">{children}</span>}
      {page > 1 && (
        <LinkButton variant="secondary" href={to(page - 1)}>
          <Icon name="back" size={20} />
          قبلی
        </LinkButton>
      )}
      {page * pageSize < total && (
        <LinkButton variant="secondary" href={to(page + 1)}>
          بعدی
          <Icon name="next" size={20} />
        </LinkButton>
      )}
    </nav>
  );
}
