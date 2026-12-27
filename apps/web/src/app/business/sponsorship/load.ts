import 'server-only';
import type { MySponsorship } from '@ride/shared';
import { redirect } from 'next/navigation';
import { session } from '@/lib/session';
import { getMyBusiness } from '../mine';

/** only a business that staff have approved can buy something */
export async function mySponsorship(here: string) {
  const b = await getMyBusiness(here);
  if (b?.status !== 'approved') redirect('/business');
  return {
    business: b,
    ...(await session.apiForRender<MySponsorship>('/business/campaigns', here)),
  };
}
