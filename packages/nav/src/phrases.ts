import { clipText, type ClipId } from './clips';
import type { NavManeuver } from './route';

/** What the arrow on the screen shows. */
export type Arrow =
  | 'straight'
  | 'slight-right'
  | 'slight-left'
  | 'right'
  | 'left'
  | 'sharp-right'
  | 'sharp-left'
  | 'uturn'
  | 'roundabout'
  | 'merge'
  | 'stop'
  | 'arrive'
  | 'unknown';

export interface Action {
  arrow: Arrow;
  /** said at the maneuver itself */
  now: ClipId[];
  /** said after «۵۰۰ متر دیگر» */
  soon: ClipId[];
}

const same = (arrow: Arrow, ...clips: ClipId[]): Action => ({ arrow, now: clips, soon: clips });

/** Bends the road makes by itself need no words. */
const STRAIGHT_DEG = 20;
const SLIGHT_DEG = 45;
const SHARP_DEG = 120;
const UTURN_DEG = 165;

/** null = nothing to do or say there: the start, or the road simply going on. */
export function actionFor(m: NavManeuver): Action | null {
  switch (m.type) {
    case 'depart':
    case 'continue':
      return null;
    case 'arrive':
      return { arrow: 'arrive', now: ['arrived'], soon: ['arrive-soon'] };
    case 'waypoint':
      return { arrow: 'stop', now: ['stop-reached'], soon: ['stop-soon'] };
    case 'uturn':
      return same('uturn', 'uturn');
    case 'merge':
      return same('merge', 'merge');
    case 'roundabout':
      return m.exit !== undefined && m.exit >= 1 && m.exit <= 6
        ? same('roundabout', 'roundabout', `exit-${m.exit}` as ClipId)
        : same('roundabout', 'roundabout', 'check-map'); // better than a guess
  }
  const deg = m.turnDeg;
  if (deg === undefined) return same('unknown', 'check-map');
  const side = deg > 0 ? 'right' : 'left';
  if (m.type === 'fork') {
    if (deg === 0) return same('straight', 'straight');
    return same(`slight-${side}`, `keep-${side}`);
  }
  if (m.type !== 'turn') return same('unknown', 'check-map');
  const size = Math.abs(deg);
  if (size < STRAIGHT_DEG) return null;
  if (size < SLIGHT_DEG) return same(`slight-${side}`, `slight-${side}`);
  if (size <= SHARP_DEG) return same(side, `turn-${side}`);
  if (size < UTURN_DEG) return same(`sharp-${side}`, `sharp-${side}`);
  return same('uturn', 'uturn');
}

/** Number words run on; between phrases there is a short pause. */
export function sentence(clips: readonly ClipId[]): string {
  let out = '';
  clips.forEach((c, i) => {
    const before = clips[i - 1];
    const runsOn =
      !before ||
      before.startsWith('n-') ||
      before === 'then' ||
      (before === 'km' && c === 'continue');
    out += i === 0 ? clipText(c) : `${runsOn ? ' ' : c === 'then' ? ' ' : '، '}${clipText(c)}`;
  });
  return out;
}
