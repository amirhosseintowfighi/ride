import { icons, type IconName } from './icons';
import { svgText, type Shape } from './shape';

/** The colours of both maps, the app's and the web's (docs/design/DESIGN.md §3). */
export interface MapColours {
  land: string;
  water: string;
  /** around the water: at night land and water are nearly the same */
  shore: string;
  minor: string;
  major: string;
  /** under the major roads, where they are as light as the land */
  majorCasing: string | null;
  motorway: string;
  border: string;
  /** names of towns and places */
  name: string;
  halo: string;
  route: string;
  routeCasing: string;
}

const dark: MapColours = {
  land: '#0F1418',
  water: '#0B1B22',
  shore: '#2B4A57',
  minor: '#2A3138',
  major: '#4A555F',
  majorCasing: null,
  motorway: '#5F6B76',
  border: '#5F6B76',
  name: '#C7D0D8',
  halo: '#0F1418',
  route: '#FFB020',
  routeCasing: '#0B0E11',
};
const light: MapColours = {
  land: '#EFE8DA',
  water: '#C9D9DC',
  shore: '#9DB4B9',
  minor: '#DDD3C0',
  major: '#FFFFFF',
  majorCasing: '#CBBFA8',
  motorway: '#B9AC94',
  border: '#8C8371',
  name: '#12171C',
  halo: '#EFE8DA',
  route: '#B86A00',
  routeCasing: '#12171C',
};
export const mapColours = { dark, light };
export type MapTheme = keyof typeof mapColours;

/** Places look the same by day and by night: a dark disc with a light rim, the symbol on it. */
export const mark = {
  disc: '#12171C',
  rim: '#8A94A0',
  symbol: '#FFB020',
  /** hospitals */
  danger: '#FF5C5C',
  /** px or dp, rim included */
  size: 30,
} as const;
/** nearer than this a place is a symbol, further away a dot */
export const SYMBOL_ZOOM = 11;

const PLACE_ICONS: Record<string, IconName> = {
  attraction: 'landmark',
  fuel: 'fuel',
  repair: 'wrench',
  rest: 'coffee',
  restaurant: 'utensils',
  hotel: 'bed',
  camp: 'tent',
  hospital: 'plus', // the cross; Lucide's hospital is a house at this size
};
/** For a category that staff add later. */
export const OTHER_PLACE = 'place';
const HOSPITAL = 'hospital';
export const placeCategories = Object.keys(PLACE_ICONS);

const s = mark.size;
const disc: Shape = [
  'circle',
  { cx: s / 2, cy: s / 2, r: s / 2 - 0.75, fill: 'paper', stroke: 'ink', strokeWidth: 1.5 },
];
const symbol = (icon: IconName, scale: number, strokeWidth: number): Shape => {
  const at = (s - 24 * scale) / 2;
  return [
    'g',
    { transform: `translate(${at} ${at}) scale(${scale})`, stroke: 'accent', strokeWidth },
    icons[icon],
  ];
};
const svg = (shapes: Shape[], accent: string) =>
  svgText(shapes, [s, s], 2, { ink: mark.rim, accent, paper: mark.disc });

/** The bitmaps of the map as SVG, by the name that the layers use. The tick lies over a symbol. */
export const mapImages: Record<string, string> = {
  ...Object.fromEntries(
    [...Object.entries(PLACE_ICONS), [OTHER_PLACE, 'pin'] as const].map(([key, icon]) => [
      key,
      key === HOSPITAL
        ? svg([disc, symbol(icon, 0.85, 3.5)], mark.danger)
        : svg([disc, symbol(icon, 0.75, 2.2)], mark.symbol),
    ]),
  ),
  verified: svg(
    [
      ['circle', { cx: 24, cy: 6, r: 5.25, fill: 'accent', stroke: 'paper', strokeWidth: 1.5 }],
      ['path', { d: 'M21.6 6.2l1.7 1.7 3.1-3.4', stroke: 'paper', strokeWidth: 1.6 }],
    ],
    mark.symbol,
  ),
};

// What follows is written in the style language that MapLibre has in common on the web and on phones.
type Get = ['get', string];
/** the image of a place */
export const placeImage: ['match', Get, string[], Get, string] = [
  'match',
  ['get', 'category'],
  placeCategories,
  ['get', 'category'],
  OTHER_PLACE,
];
/** the colour of its dot */
export const placeColour: ['match', Get, string, string, string] = [
  'match',
  ['get', 'category'],
  HOSPITAL,
  mark.danger,
  mark.symbol,
];
