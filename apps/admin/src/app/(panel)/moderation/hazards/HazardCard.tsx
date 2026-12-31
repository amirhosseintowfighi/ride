'use client';

import {
  formatJalaliDate,
  formatNumberFa,
  formatTehranTime,
  HAZARDS_FA,
  toPersianDigits,
  type AdminHazard,
} from '@ride/shared';
import { Icon } from '@ride/ui/web';
import { useActionState } from 'react';
import { Alert, Button } from '@/components/ui';
import { moderateHazardAction } from '../../communityActions';

const when = (iso: string) =>
  `${formatJalaliDate(new Date(iso))}، ${formatTehranTime(new Date(iso))}`;

export function HazardCard({
  hazard: h,
  canModerate,
}: {
  hazard: AdminHazard;
  canModerate: boolean;
}) {
  const [state, action, pending] = useActionState(
    moderateHazardAction.bind(null, { id: h.id, hasAudio: h.hasAudio }),
    {},
  );
  return (
    <li className="card space-y-3 p-4" data-hazard={h.id}>
      <p className="flex items-center gap-2 font-bold">
        <Icon name={h.type} className="shrink-0 text-accent-text" />
        {HAZARDS_FA[h.type]}
      </p>
      <p className="text-muted">
        {h.author ?? 'بدون نام'} · {when(h.reportedAt)}
      </p>
      <p>
        {h.live ? `تا ${when(h.expiresAt)} روی نقشه` : 'روی نقشه نیست'} · هنوز هست:{' '}
        {formatNumberFa(h.confirms)} · دیگر نیست: {formatNumberFa(h.denies)}
      </p>
      <p>
        <a
          href={`https://www.openstreetmap.org/?mlat=${h.lat}&mlon=${h.lon}#map=15/${h.lat}/${h.lon}`}
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          <span dir="ltr">
            {toPersianDigits(h.lat.toFixed(5))}, {toPersianDigits(h.lon.toFixed(5))}
          </span>
        </a>
      </p>
      {h.hasAudio && (
        <audio
          controls
          preload="none"
          src={`/hazard-audio/${h.id}`}
          className="w-full"
          aria-label="صدای موتورسوار"
        />
      )}
      {state.error && <Alert>{state.error}</Alert>}
      {canModerate && (
        <form action={action} className="flex flex-wrap gap-2">
          {h.moderation !== 'approved' && (
            <Button type="submit" name="decision" value="approved" disabled={pending}>
              تأیید
            </Button>
          )}
          {h.moderation !== 'rejected' && (
            <Button
              type="submit"
              name="decision"
              value="rejected"
              variant="danger"
              disabled={pending}
            >
              برداشتن از نقشه
            </Button>
          )}
        </form>
      )}
    </li>
  );
}
