import { PageHead } from '@/components/ui';
import { NewRouteForm } from './NewRouteForm';

export default function NewRoutePage() {
  return (
    <main className="space-y-6">
      <PageHead title="مسیر تازه" />
      <NewRouteForm />
    </main>
  );
}
