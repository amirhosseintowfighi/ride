import { t } from '@ride/shared';
import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return (
    <main className="mx-auto mt-24 max-w-sm rounded-xl border border-zinc-200 bg-white p-8">
      <h1 className="mb-6 text-2xl font-bold">{t('app.name')} · ورود مدیران</h1>
      <LoginForm />
    </main>
  );
}
