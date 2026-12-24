import { hazardTypeSchema, type Hazard, type HazardType } from '@ride/shared';
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';
import { ApiError } from '../api/client';
import type { Api } from '../api/endpoints';
import { serial } from '../serial';
import { uuid } from '../uuid';

const reportSchema = z.object({
  id: z.string(),
  type: hazardTypeSchema,
  lat: z.number(),
  lon: z.number(),
  headingDeg: z.number().nullable(),
  reportedAt: z.string(),
  /** a recorded voice note that is not sent yet */
  voice: z.string().nullable(),
  /** the report itself is on the server */
  sent: z.boolean(),
});
export type QueuedHazard = z.infer<typeof reportSchema>;

export interface HazardDisk {
  load(): QueuedHazard[];
  save(q: QueuedHazard[]): void;
  clear(): void;
}
export function memoryHazards(): HazardDisk {
  let q: QueuedHazard[] = [];
  return { load: () => q, save: (n) => void (q = n), clear: () => void (q = []) };
}
export function createHazardDisk(): HazardDisk {
  const file = new File(Paths.document, 'hazards.json');
  return {
    load() {
      try {
        return file.exists ? z.array(reportSchema).parse(JSON.parse(file.textSync())) : [];
      } catch {
        return [];
      }
    },
    save(q) {
      if (!file.exists) file.create();
      file.writeSync(JSON.stringify(q));
    },
    clear: () => {
      if (file.exists) file.delete();
    },
  };
}

export function queueHazard(
  disk: HazardDisk,
  type: HazardType,
  at: { lat: number; lon: number; headingDeg: number | null },
): QueuedHazard {
  const r = {
    id: uuid(),
    type,
    ...at,
    reportedAt: new Date().toISOString(),
    voice: null,
    sent: false,
  };
  disk.save([...disk.load(), r]);
  return r;
}

/** The report may have left already; then only its voice note waits. */
export function addVoice(disk: HazardDisk, r: QueuedHazard, voice: string) {
  const queue = disk.load();
  disk.save(
    queue.some((q) => q.id === r.id)
      ? queue.map((q) => (q.id === r.id ? { ...q, voice } : q))
      : [...queue, { ...r, voice, sent: true }],
  );
}

export const dropHazard = (disk: HazardDisk, id: string) =>
  disk.save(disk.load().filter((q) => q.id !== id));

type Sender = Pick<Api, 'reportHazard' | 'hazardVoice'>;
const REFUSED = [400, 404, 409, 413, 415, 422];

/** Sends what waits. The answer per report id; it can be someone else's report of the same thing. */
async function send(disk: HazardDisk, api: Sender): Promise<Map<string, Hazard>> {
  const answers = new Map<string, Hazard>();
  const change = (id: string, over: Partial<QueuedHazard>) =>
    disk.save(disk.load().map((q) => (q.id === id ? { ...q, ...over } : q)));
  for (const { id } of disk.load()) {
    // read again: the rider may have added a voice note or taken the report back meanwhile
    const now = () => disk.load().find((q) => q.id === id);
    const r = now();
    if (!r) continue;
    try {
      if (!r.sent) {
        const { voice: _voice, sent: _sent, ...body } = r;
        const h = await api.reportHazard(body);
        answers.set(id, h);
        // counted as a confirmation of another report: a voice note has no place there
        if (h.id !== id) dropHazard(disk, id);
        else change(id, { sent: true });
      }
      const voice = now()?.voice;
      if (voice) await api.hazardVoice(id, voice);
      dropHazard(disk, id);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (!REFUSED.includes(status)) return answers; // no network, or too many today: later
      dropHazard(disk, id);
    }
  }
  return answers;
}

export const flushHazards = (disk: HazardDisk, api: Sender) => serial(disk, () => send(disk, api));
