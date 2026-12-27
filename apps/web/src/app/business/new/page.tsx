import { Page } from '@/components/ui';
import { getBasemaps, getCategories } from '@/lib/api';
import { PlaceForm } from '../forms';
import { openBusiness } from '../mine';

export default async function NewPlacePage() {
  await openBusiness('/business/new');
  const [categories, basemaps] = await Promise.all([getCategories(), getBasemaps()]);
  return (
    <Page title="مکان تازه">
      <p>بعد از بررسی روی نقشه می‌آید.</p>
      <PlaceForm categories={categories} basemaps={basemaps} />
    </Page>
  );
}
