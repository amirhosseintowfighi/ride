import { safeNext } from '@ride/bff';
import { FormCard, Page } from '@/components/ui';
import { LoginForm } from './LoginForm';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Page title="ورود به حساب" motif>
      <p>
        با همان شماره‌ای وارد شو که در برنامه‌ی گوشی داری. اگر حساب نداری، همین‌جا ساخته می‌شود.
      </p>
      <FormCard>
        <LoginForm next={safeNext((await searchParams).next, '/account')} />
      </FormCard>
    </Page>
  );
}
