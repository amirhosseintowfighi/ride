import { sponsoredPlaceSchema, type SponsoredPlace } from '@ride/shared';
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';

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
