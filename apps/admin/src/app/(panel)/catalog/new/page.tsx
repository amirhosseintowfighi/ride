import type { Me } from '@ride/shared';
import { redirect } from 'next/navigation';
import { apiForRender, canWriteCatalog } from '@/lib/session';
import { PageHead } from '@/components/ui';
import { createModelAction } from '../actions';
import { ModelForm } from '../ModelForm';

export default async function NewModelPage() {
  const me = await apiForRender<Me>('/me', '/catalog/new');
  if (!canWriteCatalog(me)) redirect('/catalog');
  return (
    <main className="space-y-6">
      <PageHead title="افزودن مدل موتورسیکلت" />
      <ModelForm action={createModelAction} readOnly={false} />
    </main>
  );
}
