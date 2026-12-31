import type { Me, MotorcycleModel } from '@ride/shared';
import { notFound } from 'next/navigation';
import { ApiError, apiForRender, canWriteCatalog } from '@/lib/session';
import { PageHead } from '@/components/ui';
import { deleteModelAction, updateModelAction } from '../actions';
import { ModelForm } from '../ModelForm';

export default async function EditModelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await apiForRender<Me>('/me', `/catalog/${id}`);
  let model: MotorcycleModel;
  try {
    model = await apiForRender<MotorcycleModel>(`/motorcycle-models/${id}`, `/catalog/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  return (
    <main className="space-y-6">
      <PageHead title={`${model.make} ${model.model}`} ltr />
      <ModelForm
        model={model}
        action={updateModelAction.bind(null, id)}
        deleteAction={deleteModelAction.bind(null, id)}
        readOnly={!canWriteCatalog(me)}
      />
    </main>
  );
}
