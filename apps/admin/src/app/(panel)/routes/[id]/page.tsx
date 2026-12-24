import type { AdminRoute, Me, OfflinePack } from '@ride/shared';
import { notFound } from 'next/navigation';
import { ApiError, apiForRender, canWriteRoutes } from '@/lib/session';
import { SOURCE_FA } from '../../places/fields';
import { STATUS_FA } from '../fields';
import { LineEditor } from './LineEditor';
import { RouteForm } from './RouteForm';
import { RoutePhotos } from './RoutePhotos';
import { StatusButtons } from './StatusButtons';

export default async function EditRoutePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const here = `/routes/${id}`;
  let route: AdminRoute;
  try {
    route = await apiForRender<AdminRoute>(`/admin/routes/${id}`, here);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const [me, { packs }] = await Promise.all([
    apiForRender<Me>('/me', here),
    apiForRender<{ packs: OfflinePack[] }>('/packs', here),
  ]);
  const canWrite = canWriteRoutes(me);
  return (
    <main className="space-y-10">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">{route.title}</h1>
        <p className="text-sm text-zinc-500">
          <span data-testid="route-status">{STATUS_FA[route.status]}</span> · منبع:{' '}
          {SOURCE_FA[route.source]} · <span dir="ltr">{route.slug}</span>
        </p>
        {route.source === 'seed' && canWrite && (
          <p className="text-sm text-zinc-500">
            این مسیر نمونه از جاده‌های OpenStreetMap ساخته شده. با ذخیره‌ی تغییرات «ادمین» می‌شود و
            اجرای دوباره‌ی seed آن را عوض نمی‌کند.
          </p>
        )}
        {canWrite && <StatusButtons id={id} status={route.status} />}
      </div>
      <LineEditor
        key={route.updatedAt}
        route={route}
        readOnly={!canWrite}
        basemaps={packs.map((p) => ({
          url: `/basemap/${p.regionKey}/${p.version}`,
          nameFa: p.nameFa,
          bbox: p.bbox,
        }))}
      />
      <RouteForm route={route} readOnly={!canWrite} />
      <RoutePhotos route={route} canWrite={canWrite} />
    </main>
  );
}
