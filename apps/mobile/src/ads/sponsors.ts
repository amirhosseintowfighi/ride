import {
  pickSponsored,
  sponsoredPlaceSchema,
  tehranDay,
  type AdEvent,
  type SponsoredPlace,
} from '@ride/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { useCallback, useMemo, useState } from 'react';
import { z } from 'zod';
import type { Api } from '../api/endpoints';
import { getAppDeps, useApi } from '../AppContext';
import { useSession } from '../session/session';

/**
 * Places in the results come from the map on the phone, so the list of sponsored ones is kept
 * there too, whole (asking for an area would tell the server where the rider is). A place whose
 * mark has not reached the phone is an ordinary place: being sponsored changes nothing else.
 */
export interface SponsorsDisk {
  load(): SponsoredPlace[];
  save(list: SponsoredPlace[]): void;
}

export function memorySponsors(list: SponsoredPlace[] = []): SponsorsDisk {
  return { load: () => list, save: (l) => void (list = l) };
}

export function createSponsorsDisk(): SponsorsDisk {
  const file = new File(Paths.document, 'sponsors.json');
  return {
    load() {
      try {
        return file.exists ? z.array(sponsoredPlaceSchema).parse(JSON.parse(file.textSync())) : [];
      } catch {
        return [];
      }
    },
    save(list) {
      if (!file.exists) file.create();
      file.writeSync(JSON.stringify(list));
    },
  };
}

export const sponsorsQuery = (api: Api, disk: SponsorsDisk) =>
  queryOptions({
    queryKey: ['sponsors'],
    queryFn: async () => {
      const list = await api.sponsoredPlaces();
      disk.save(list);
      return list;
    },
  });

export function useSponsors() {
  const api = useApi();
  const { sponsors } = getAppDeps();
  const online = useSession((s) => s.status) === 'online';
  const { data } = useQuery({ ...sponsorsQuery(api, sponsors), enabled: online });
  const [kept] = useState(() => sponsors.load());
  const today = tehranDay(Date.now());
  const list = data ?? kept;
  const labels = useMemo(
    () => new Map(list.filter((s) => s.endsOn >= today).map((s) => [s.placeId, s.label])),
    [list, today],
  );
  const { maxPerAnswer = 0, maxInTop3 = 0 } = list[0] ?? {};
  return {
    /** the marks in one list, `ids` in its order; the sponsored places over the cap are ordinary results */
    labelsIn: useCallback(
      (ids: string[]) => {
        const shown = pickSponsored(
          ids,
          (id) => labels.has(id),
          { maxPerAnswer, maxInTop3 },
          today,
        );
        return new Map([...shown].map((id) => [id, labels.get(id)!]));
      },
      [labels, maxPerAnswer, maxInTop3, today],
    ),
    labelOf: (placeId: string) => labels.get(placeId) ?? null,
    /** only a count; without a connection it is lost, not kept */
    called: (placeId: string) => {
      if (online) void api.placeCalled(placeId).catch(() => {});
    },
    seen: (event: AdEvent, ids: string[]) => {
      if (online) void api.sponsoredEvent(event, ids).catch(() => {});
    },
  };
}
