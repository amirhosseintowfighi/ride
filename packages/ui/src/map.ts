import { icons, type IconName } from './icons';
import { svgText, type Shape } from './shape';

/** The map of the app and of the web (docs/design/DESIGN.md §3). Riding always takes the dark one. */
export interface MapColours {
  /** where there is no map */
  bg: string;
  land: string;
  water: string;
  /** a thin line around the water: at night land and water are nearly the same */
  shore: string;
  minor: string;
  major: string;
  /** by day the major roads are white and need an edge */
  majorEdge: string | null;
  motorway: string;
  border: string;
  names: string;
  halo: string;
  route: string;
  routeEdge: string;
  /** places from far away */
  dot: string;
  dangerDot: string;
  /** places close by: a symbol on a disc with a ring */
  disc: string;
  ring: string;
  symbol: string;
  danger: string;
}

const dark: MapColours = {
  bg: '#0B0E11',
  land: '#0F1418',
  water: '#0B1B22',
  shore: '#2B4A57',
  minor: '#2A3138',
  major: '#4A555F',
  majorEdge: null,
  motorway: '#5F6B76',
  border: '#5F6B76',
  names: '#C7D0D8',
  halo: '#0F1418',
  route: '#FFB020',
  routeEdge: '#0B0E11',
  dot: '#FFB020',
  dangerDot: '#FF5C5C',
  disc: '#12171C',
  ring: '#8A94A0',
  symbol: '#FFB020',
  danger: '#FF5C5C',
};
const light: MapColours = {
  bg: '#F5F2EC',
  land: '#EFE8DA',
  water: '#C9D9DC',
  shore: '#9DB4B9',
  minor: '#DDD3C0',
  major: '#FFFFFF',
  majorEdge: '#978B73',
  motorway: '#B9AC94',
  border: '#8C8371',
  names: '#12171C',
  halo: '#EFE8DA',
  route: '#B86A00',
  routeEdge: '#12171C',
  dot: '#B86A00',
  dangerDot: '#C42B2B',
  // slate, not ink: the names stay the darkest thing on the map
  disc: '#3D4751',
  ring: '#FFFFFF',
  symbol: '#FFB020',
  danger: '#FF5C5C',
};
export const mapColours = { dark, light };
export type MapTheme = keyof typeof mapColours;

/** the icons of the place categories; `pin` stands for any that staff add later */
const PLACES = [
  'fuel',
  'wrench',
  'coffee',
  'utensils',
  'bed',
  'hospital',
  'landmark',
  'tent',
  'pin',
] as const satisfies readonly IconName[];
const HAZARDS = [
  'gravel',
  'oil',
  'construction',
  'animals',
  'closure',
  'checkpoint',
] as const satisfies readonly IconName[];

/** name of the symbol for a place, from the icon of its category */
export const placeSymbol = (icon: string | undefined, verified: boolean) =>
  `place-${(PLACES as readonly (string | undefined)[]).includes(icon) ? icon : 'pin'}${verified ? '-verified' : ''}`;
export const hazardSymbol = (type: string) => `hazard-${type}`;

export const mapSymbols: readonly string[] = [
  ...PLACES.flatMap((p) => [placeSymbol(p, false), placeSymbol(p, true)]),
  ...HAZARDS.map(hazardSymbol),
];

/** px on the web, dp in the app */
export const SYMBOL_SIZE = 36;
const MIDDLE = SYMBOL_SIZE / 2;
const centred = (icon: IconName, size: number, attrs: Shape[1]): Shape => {
  const scale = size / 24;
  const at = MIDDLE - size / 2;
  return [
    'g',
    { ...attrs, transform: `translate(${at} ${at}) scale(${scale})`, strokeWidth: 2 },
    icons[icon],
  ];
};

/** One symbol as a picture. Places are round and dark, hazards are a sign standing on its corner. */
export function symbolSvg(name: string, theme: MapTheme): string {
  const m = mapColours[theme];
  const [kind, icon, verified] = name.split('-') as [string, IconName, string?];
  const [shapes, colours]: [Shape[], Parameters<typeof svgText>[3]] =
    kind === 'hazard'
      ? [
          [
            [
              'rect',
              {
                x: MIDDLE - 11.5,
                y: MIDDLE - 11.5,
                width: 23,
                height: 23,
                rx: 4,
                fill: 'paper',
                transform: `rotate(45 ${MIDDLE} ${MIDDLE})`,
              },
            ],
            centred(icon, 16, {}),
          ],
          { paper: m.symbol, ink: dark.disc, accent: m.symbol },
        ]
      : [
          [
            ['circle', { cx: MIDDLE, cy: MIDDLE, r: 14, fill: 'paper' }],
            centred(icon, 17, { stroke: 'accent' }),
            ...(verified
              ? ([
                  ['circle', { cx: 28, cy: 8, r: 6, fill: 'ink', stroke: 'paper' }],
                  ['path', { d: 'M25.4 8.2l1.8 1.8 3.4-3.6', stroke: 'paper' }],
                ] satisfies Shape[])
              : []),
          ],
          { paper: m.disc, ink: m.ring, accent: icon === 'hospital' ? m.danger : m.symbol },
        ];
  return svgText(shapes, [SYMBOL_SIZE, SYMBOL_SIZE], 1.5, colours).replace(
    '<svg ',
    `<svg width="${SYMBOL_SIZE}" height="${SYMBOL_SIZE}" `,
  );
}
