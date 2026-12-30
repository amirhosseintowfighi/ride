import type { Shape } from './shape';

/**
 * 320 × 240, drawn with a 2 px line. Riders go to the left, which is forward for people who read
 * from the right.
 */
export const ART_SIZE = [320, 240] as const;

const p = (d: string, more: Shape[1] = {}): Shape => ['path', { d, ...more }];
const amber = { stroke: 'accent' } as const;
const dot = (cx: number, cy: number, r: number, fill: 'ink' | 'accent' = 'ink'): Shape => [
  'circle',
  { cx, cy, r, fill, stroke: 'none' },
];
const at = (x: number, y: number, ...shapes: Shape[]): Shape => [
  'g',
  { transform: `translate(${x} ${y})` },
  shapes,
];
/** further away */
const small = (x: number, y: number, ...shapes: Shape[]): Shape => [
  'g',
  { transform: `translate(${x} ${y}) scale(0.72)` },
  shapes,
];

/** a wheel around 0,0 */
const wheel: Shape[] = [
  ['circle', { cx: 0, cy: 0, r: 21, fill: 'paper' }],
  ['circle', { cx: 0, cy: 0, r: 14, strokeWidth: 1.5 }],
  dot(0, 0, 3),
];

/** An adventure motorcycle, 150 × 92, wheels on y = 92. */
const bike: Shape[] = [
  at(22, 71, ...wheel),
  at(124, 71, ...wheel),
  // swing arm, frame and engine
  p('M124 71 L82 62'),
  p('M56 47 L84 47 L88 65 L62 67 Z', { fill: 'paper' }),
  p('M63 53 H80 M65 58 H82', { strokeWidth: 1.5 }),
  // exhaust, going up
  p('M64 67 Q76 76 92 66 L120 50', { strokeWidth: 1.5 }),
  // fork and handlebar
  p('M22 71 L43 24 L56 19'),
  // tank with the high beak
  p('M50 30 Q66 20 78 33 L82 45 L56 47 L42 38 L16 40 Q30 29 50 30 Z', { fill: 'paper' }),
  // windscreen and light
  p('M42 26 Q33 17 36 4', amber),
  dot(35, 34, 3.5, 'accent'),
  // seat and rack
  p('M78 35 Q92 42 118 34 L146 31 M82 45 L112 42'),
  // side case
  ['rect', { x: 98, y: 41, width: 34, height: 23, rx: 4, fill: 'paper' }],
  p('M98 48 H132', { strokeWidth: 1.5 }),
];

/** sits on `bike` */
const rider: Shape[] = [
  // leg, back, arm
  p('M92 36 L66 40 L72 64 L60 66'),
  p('M74 -14 Q94 -4 96 34 L78 35 Q74 16 68 2 Z', { fill: 'paper' }),
  p('M76 -2 L66 14 L54 19'),
  // helmet with a peak and the visor
  p('M58 -22 A14 14 0 1 1 74 -13 L62 -13 Z', { fill: 'paper' }),
  p('M60 -30 L48 -31'),
  p('M58 -23 L68 -24', amber),
];

const ground = (y: number, x1 = 20, x2 = 300) => p(`M${x1} ${y} H${x2}`);
const sun = (cx: number, cy: number, r = 15): Shape => ['circle', { cx, cy, r, ...amber }];
const pin = (x: number, y: number): Shape =>
  at(
    x,
    y,
    p('M0 0 C-5 -9 -14 -16 -14 -26 A14 14 0 0 1 14 -26 C14 -16 5 -9 0 0 Z', {
      ...amber,
      fill: 'paper',
    }),
    dot(0, -26, 4.5, 'accent'),
  );
const flag = (x: number, y: number, h = 58): Shape =>
  at(
    x,
    y,
    p(`M0 0 V${-h}`),
    p(
      `M0 ${-h} Q-12 ${-h - 7} -22 ${-h} T-40 ${-h} V${-h + 24} Q-30 ${-h + 17} -20 ${-h + 24} T0 ${-h + 24} Z`,
      {
        ...amber,
        fill: 'paper',
      },
    ),
  );
const dashed = { strokeDasharray: '1 8' } as const;

export const illustrations = {
  // ───── scenes ─────
  /** a folded map, the way over it */
  plan: [
    p('M46 74 L120 52 L200 74 L274 52 V176 L200 198 L120 176 L46 198 Z', { fill: 'paper' }),
    p('M120 52 V176 M200 74 V198', { strokeWidth: 1.5 }),
    p('M46 118 Q74 100 88 74 M46 160 Q82 150 120 158 M200 118 Q240 118 274 92', {
      strokeWidth: 1.5,
    }),
    p('M240 160 Q236 124 200 132 T140 128 T92 142', { ...amber, strokeWidth: 3 }),
    dot(240, 160, 5),
    pin(92, 142),
    p('M210 34 h26 M223 21 v26', { strokeWidth: 1.5 }),
  ],
  /** through the mountains */
  ride: [
    sun(64, 58),
    p('M14 150 L78 84 L104 110 L160 48 L232 124 L254 104 L306 150', { strokeWidth: 1.5 }),
    p('M160 48 L150 78 L164 90 L156 108 M78 84 L74 102 L84 112', { strokeWidth: 1.5 }),
    ground(206, 14, 306),
    p('M40 220 H84 M112 220 H156 M184 220 H228 M256 220 H284', { strokeWidth: 1.5 }),
    at(92, 114, ...bike, ...rider),
    p('M262 156 H290 M270 174 H304', amber),
  ],
  /** at the pump, not alone */
  fuel: [
    ground(206, 12, 308),
    // the companion waits behind
    p('M216 176 H306', { strokeWidth: 1.5 }),
    small(204, 110, ...bike, ...rider),
    at(70, 114, ...bike),
    p('M148 178 L160 206', { strokeWidth: 1.5 }),
    // the pump and its hose
    ['rect', { x: 14, y: 82, width: 46, height: 124, rx: 7, fill: 'paper' }],
    ['rect', { x: 23, y: 93, width: 28, height: 22, rx: 3, ...amber }],
    p('M60 104 h6 q8 0 8 8 v14 q0 8 8 8 t8 -8 v-6', { strokeWidth: 1.5 }),
    p('M37 134 C33 140 30 143 30 148 a7 7 0 0 0 14 0 C44 143 41 140 37 134 Z', {
      fill: 'accent',
      stroke: 'none',
    }),
  ],
  // ───── nothing here yet ─────
  noTrips: [
    p('M250 190 C200 190 236 132 176 138 S116 172 78 138', { ...dashed, strokeWidth: 3 }),
    pin(78, 130),
    ['circle', { cx: 250, cy: 190, r: 7, fill: 'paper' }],
    p('M56 146 Q78 158 100 146 M226 198 Q250 212 274 198', { strokeWidth: 1.5 }),
    p('M184 60 L212 88 L240 52 L276 96', { strokeWidth: 1.5 }),
  ],
  /** parked */
  noRides: [
    ground(186),
    at(80, 94, ...bike),
    p('M158 158 L170 186', { strokeWidth: 1.5 }),
    p('M46 62 H70 M58 50 V74 M262 74 H278 M270 66 V82', { strokeWidth: 1.5 }),
    p('M124 206 H188', amber),
  ],
  /** a signpost without names */
  noRoutes: [
    p('M160 206 V52'),
    p('M160 62 H82 L66 78 L82 94 H160 Z', { ...amber, fill: 'paper' }),
    p('M160 106 H232 L248 122 L232 138 H160 Z', { fill: 'paper' }),
    p('M96 78 H142 M178 122 H222', dashed),
    p('M36 206 L84 160 L108 182 L132 158 M188 206 L232 164 L254 184 L268 172 L296 206', {
      strokeWidth: 1.5,
    }),
    ground(206),
  ],
  noReviews: [
    p(
      'M72 58 H248 a14 14 0 0 1 14 14 V146 a14 14 0 0 1 -14 14 H128 L98 190 V160 H72 a14 14 0 0 1 -14 -14 V72 a14 14 0 0 1 14 -14 Z',
      {
        fill: 'paper',
      },
    ),
    ...[112, 160, 208].map((x, i) =>
      at(
        x,
        109,
        p(
          'M0 -17 L5 -5.5 L17 -4.5 L8 3.5 L10.5 15.5 L0 9 L-10.5 15.5 L-8 3.5 L-17 -4.5 L-5 -5.5 Z',
          i === 2 ? amber : {},
        ),
      ),
    ),
  ],
  /** an open road */
  noHazards: [
    p('M28 118 H292', { strokeWidth: 1.5 }),
    p('M60 118 L104 78 L128 98 L172 56 L238 118', { strokeWidth: 1.5 }),
    p('M146 118 L58 214 M174 118 L262 214'),
    p('M160 126 V138 M160 150 V168 M160 182 V208', { strokeWidth: 3 }),
    ['circle', { cx: 250, cy: 74, r: 22, ...amber, fill: 'paper' }],
    p('M240 75 L247 82 L261 67', { ...amber, strokeWidth: 3 }),
  ],
  noPack: [
    ['rect', { x: 108, y: 30, width: 104, height: 180, rx: 16, fill: 'paper' }],
    p('M148 42 H172', { strokeWidth: 1.5 }),
    p('M108 92 Q142 84 158 58 T212 62 M108 172 Q150 160 170 178 T212 166', { strokeWidth: 1.5 }),
    p('M160 98 V142 M142 126 L160 144 L178 126 M140 158 H180', { ...amber, strokeWidth: 3 }),
    p('M66 76 H88 M58 120 H88 M66 164 H88 M232 76 H254 M232 120 H262 M232 164 H254', dashed),
  ],
  // ───── errors ─────
  /** a mast nobody hears */
  offline: [
    p('M160 98 L132 206 M160 98 L188 206 M150 138 H170 M144 162 H176 M138 186 H182'),
    dot(160, 92, 6, 'accent'),
    p('M136 116 A34 34 0 0 1 136 68 M184 68 A34 34 0 0 1 184 116', amber),
    p('M118 134 A60 60 0 0 1 118 50 M202 50 A60 60 0 0 1 202 134', dashed),
    p('M20 206 L58 168 L82 190 L104 172 L126 190 M196 190 L236 150 L300 206', { strokeWidth: 1.5 }),
    ground(206),
  ],
  /** a wheel off, a wrench beside it */
  broken: [
    ground(196),
    ['circle', { cx: 122, cy: 132, r: 64 }],
    ['circle', { cx: 122, cy: 132, r: 48, strokeWidth: 1.5 }],
    ['circle', { cx: 122, cy: 132, r: 11 }],
    p(
      'M122 121 V84 M122 143 V180 M111 132 H74 M133 132 H170 M130 124 L156 98 M114 140 L88 166 M130 140 L156 166 M114 124 L88 98',
      {
        strokeWidth: 1.5,
      },
    ),
    p('M212 196 L250 118 A20 20 0 1 1 268 126 L230 196 Z', { ...amber, fill: 'paper' }),
    p('M254 88 L262 104 L276 98 L272 82', { ...amber, fill: 'paper' }),
    p('M196 74 L206 62 M208 84 L224 78 M190 60 L190 46', { strokeWidth: 1.5 }),
  ],
  // ───── done ─────
  arrived: [
    sun(236, 66),
    p('M20 206 L96 122 L124 146 L176 84 L300 206', { fill: 'paper' }),
    p('M176 84 L166 112 L182 126 L172 146 M96 122 L92 140 L102 150', { strokeWidth: 1.5 }),
    p('M284 224 C214 216 252 184 206 182 S176 164 188 144', { ...amber, strokeWidth: 3 }),
    flag(176, 84),
    ground(206, 8, 312),
  ],
} satisfies Record<string, Shape[]>;
export type IllustrationName = keyof typeof illustrations;
