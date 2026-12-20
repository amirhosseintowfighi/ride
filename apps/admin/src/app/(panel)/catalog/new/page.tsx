import type { Me } from '@ride/shared';
import { redirect } from 'next/navigation';
import { apiForRender, canWriteCatalog } from '@/lib/session';
import { createModelAction } from '../actions';
import { ModelForm } from '../ModelForm';

export default async function NewModelPage() {
  const me = await apiForRender<Me>('/me', '/catalog/new');
  if (!canWriteCatalog(me)) redirect('/catalog');
  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">افزودن مدل موتورسیکلت</h1>
      <ModelForm action={createModelAction} readOnly={false} />
    </main>
  );
}
