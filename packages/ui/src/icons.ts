import { lucide } from './icons.lucide';
import type { Shape } from './shape';

const p = (d: string): Shape => ['path', { d }];
const c = (cx: number, cy: number, r: number): Shape => ['circle', { cx, cy, r }];
const dot = (cx: number, cy: number, r = 1): Shape => [
  'circle',
  { cx, cy, r, fill: 'ink', stroke: 'none' },
];

/** What Lucide doesn't have, in the same style: 24 × 24, 1.5 px, round. */
const own = {
  /** an adventure bike, facing forward (left) */
  motorcycle: [
    c(5, 17, 3.5),
    c(19, 17, 3.5),
    p('M5 17 8.2 7.5 10.5 6.5'),
    p('M3.5 11.5 8 9.5q3-2 5 .5l2 1.5 5-1'),
    p('M9.5 11.5l1 4.5h4l1-4.5'),
    p('M14.5 16l4.5 1'),
    p('M8.2 7.5 7 4.5'),
  ],
  helmet: [p('M3 12a9 9 0 1 1 13 8H8q-3 0-3-3v-1'), p('M3 12h9l4 4H5'), p('M4 8.5 1.5 9')],
  /** two riders together */
  companions: [
    c(8, 7, 3),
    c(16.5, 9, 2.5),
    p('M2.5 20v-2a5.5 5.5 0 0 1 11 0v2'),
    p('M16 14.5a5 5 0 0 1 5.5 5V20'),
  ],
  /** a road full of bends */
  bends: [p('M7 21c0-5 10-3.5 10-8S7 9.5 7 3'), p('M12 21c0-3 9-3 9-8.5S12 7 12 3')],
  unpaved: [
    p('M8 3 3 21M16 3l5 18'),
    dot(12, 6),
    dot(10.5, 11),
    dot(14, 12.5),
    dot(9, 17),
    dot(13, 18.5),
    dot(16, 17),
  ],
  battery: [
    ['rect', { x: 2, y: 8, width: 20, height: 12, rx: 2 }],
    p('M6 8V5h3v3M15 8V5h3v3M6 14h4M14 14h4M16 12v4'),
  ],
  // hazards on the road
  gravel: [p('M2 21h20L4 7z'), dot(12, 8, 2.2), dot(17.5, 12.5, 1.8), dot(17, 5.5, 1.3)],
  oil: [p('M12 2c3.5 5 5.5 7.6 5.5 10.6a5.5 5.5 0 0 1-11 0C6.5 9.6 8.5 7 12 2z'), p('M4 21.5h16')],
  construction: [
    ['rect', { x: 2, y: 7, width: 20, height: 6, rx: 1 }],
    p('M6 13l4-6M11 13l4-6M16 13l4-6M6 13v8M18 13v8'),
  ],
  animals: [
    ['ellipse', { cx: 5, cy: 11, rx: 1.7, ry: 2.4 }],
    ['ellipse', { cx: 9.5, cy: 5.8, rx: 1.7, ry: 2.5 }],
    ['ellipse', { cx: 14.5, cy: 5.8, rx: 1.7, ry: 2.5 }],
    ['ellipse', { cx: 19, cy: 11, rx: 1.7, ry: 2.4 }],
    p('M12 11c3 0 5.5 3.5 5.5 6 0 4-3.5 2.5-5.5 2.5S6.5 21 6.5 17c0-2.5 2.5-6 5.5-6z'),
  ],
  closure: [c(12, 12, 10), p('M7 12h10')],
  checkpoint: [p('M12 2l8 3v6c0 5.5-3.5 9-8 11-4.5-2-8-5.5-8-11V5z')],
} satisfies Record<string, Shape[]>;

export const icons = { ...lucide, ...own };
export type IconName = keyof typeof icons;
export const ICON_STROKE = 1.5;
/** «بعدی» and «بازگشت» are already drawn for right-to-left; turns on the road are never mirrored. */
