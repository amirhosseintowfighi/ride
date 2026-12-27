import 'server-only';
import type { BusinessAccount, MyBusiness } from '@ride/shared';
import { redirect } from 'next/navigation';
import { session } from '@/lib/session';

export const getMyBusiness = async (here: string) =>
  (await session.apiForRender<MyBusiness>('/business', here)).business;

/** for the pages that need a business which may still ask for something */
export async function openBusiness(here: string) {
  const b = await getMyBusiness(here);
  if (!b || !mayAsk(b)) redirect('/business');
  return b;
}
export const mayAsk = (b: Pick<BusinessAccount, 'status'>) =>
  b.status === 'pending' || b.status === 'approved';
