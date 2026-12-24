import { distanceClips, type ClipId } from './clips';
import { actionFor, sentence, type Action } from './phrases';
import type { NavRoute } from './route';

/** Higher interrupts lower. */
export const PRIORITY = { info: 0, soon: 1, status: 2, now: 3 } as const;

export interface Announcement {
  /** a newer line about the same thing replaces an older one that is still waiting */
  topic: string;
  priority: number;
  clips: ClipId[];
  text: string;
}
export const announcement = (topic: string, priority: number, clips: ClipId[]): Announcement => ({
  topic,
  priority,
  clips,
  text: sentence(clips),
});

const BUCKET_CLIP: Record<number, ClipId> = {
  2000: 'in-2km',
  1000: 'in-1km',
  500: 'in-500m',
  200: 'in-200m',
};
/** «دو کیلومتر دیگر» is only said while it is about true. */
const TRUE_FROM = 0.75;
/** Early words by speed: about a minute and a quarter-minute ahead. */
export function bucketsFor(speedMps: number): number[] {
  const kph = speedMps * 3.6;
  if (kph >= 80) return [500, 2000];
  if (kph >= 40) return [200, 1000];
  return [200, 500];
}
/** The last words come four seconds before the turn, so there is time to hear them and act. */
export const nowDistanceM = (speedMps: number) => Math.min(120, Math.max(30, speedMps * 4));
/** two turns this close are said together */
const CHAIN_M = 150;
/** a long way without anything to do is announced */
const LONG_LEG_M = 3000;
const PASSED_M = 15;

export interface Upcoming extends Action {
  index: number;
  atM: number;
  roadName?: string;
}

/** What to say on the way along one route. Say each thing once, never late, never out of order. */
export class Announcer {
  readonly upcoming: Upcoming[];
  /** next maneuver */
  private i = 0;
  /** smallest bucket said for the next maneuver; 0 = also the last words */
  private said = Infinity;
  /** the maneuver after the next was already named with «و بعد» */
  private chained = -1;
  private legSaid = -1;
  private lastM: number | null = null;

  constructor(route: NavRoute) {
    this.upcoming = route.maneuvers.flatMap((m, index) => {
      const action = actionFor(m);
      return action
        ? [{ ...action, index, atM: m.atM, ...(m.roadName && { roadName: m.roadName }) }]
        : [];
    });
  }

  next(): Upcoming | null {
    return this.upcoming[this.i] ?? null;
  }
  afterNext(): Upcoming | null {
    const a = this.upcoming[this.i];
    const b = this.upcoming[this.i + 1];
    return a && b && b.atM - a.atM <= CHAIN_M ? b : null;
  }
  topicOf = (u: Upcoming) => `maneuver-${u.index}`;

  update(alongM: number, speedMps: number): Announcement[] {
    const out: Announcement[] = [];
    for (
      let u = this.next();
      u && u.arrow !== 'arrive' && alongM > u.atM + PASSED_M;
      u = this.next()
    ) {
      this.i++;
      this.said = Infinity;
    }
    const u = this.next();
    if (!u) return out;
    const left = u.atM - alongM;
    // With seconds between fixes the next one may be past the turn: then this is the moment.
    const stepM = this.lastM === null ? 0 : Math.min(alongM - this.lastM, speedMps * 6);
    this.lastM = alongM;

    // «رسیدید» only when it is true; the session itself says it at the destination
    const nowM =
      u.arrow === 'arrive'
        ? -1
        : u.arrow === 'stop'
          ? 30
          : Math.max(nowDistanceM(speedMps), stepM * 1.2);
    if (left <= nowM) {
      if (this.said > 0) {
        this.said = 0;
        const then = this.afterNext();
        if (then) this.chained = then.index;
        out.push(
          announcement(this.topicOf(u), PRIORITY.now, [
            ...u.now,
            ...(then ? (['then', ...then.soon] as ClipId[]) : []),
          ]),
        );
      }
      return out;
    }
    if (this.legSaid !== this.i) {
      this.legSaid = this.i;
      if (left >= LONG_LEG_M)
        out.push(
          announcement(this.topicOf(u), PRIORITY.info, [...distanceClips(left), 'continue']),
        );
    }
    if (this.chained === u.index) return out; // just named; only its last words are left
    // half the last distance said, at least: braking must not turn 1000 m into a third warning
    const bucket = bucketsFor(speedMps).find(
      (b) => left <= b && left >= b * TRUE_FROM && b <= this.said / 2,
    );
    if (bucket) {
      this.said = bucket;
      out.push(announcement(this.topicOf(u), PRIORITY.soon, [BUCKET_CLIP[bucket]!, ...u.soon]));
    }
    return out;
  }
}
