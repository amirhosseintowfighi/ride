import { t } from '@ride/shared';
import { Contour } from '@ride/ui/web';
import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center p-4">
      <Contour className="absolute inset-0 -z-10 size-full" opacity={0.06} />
      <div className="w-full max-w-sm glass p-2">
        <div className="rounded-[1rem] bg-surface p-6">
          <h1 className="mb-6 text-h1">{t('app.name')} · ورود مدیران</h1>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
