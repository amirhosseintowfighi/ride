/** The one source of the design (docs/design/DESIGN.md). Nothing else defines a colour or a size. */

export interface Theme {
  bg: string;
  surface: string;
  ink: string;
  /** secondary text, on solid only */
  muted: string;
  /** between things; never the only edge of a control */
  line: string;
  controlLine: string;
  /** fills, icons, lines, the selected state */
  accent: string;
  accentText: string;
  accentInk: string;
  success: string;
  /** the accent's hue: always with an icon and a word */
  warning: string;
  danger: string;
  dangerInk: string;
  info: string;
}

const dark: Theme = {
  bg: '#0B0E11',
  surface: '#12171C',
  ink: '#F2F5F7',
  muted: '#8A94A0',
  line: 'rgba(255,255,255,0.10)',
  controlLine: 'rgba(255,255,255,0.40)',
  accent: '#FFB020',
  accentText: '#FFB020',
  accentInk: '#0B0E11',
  success: '#3DD68C',
  warning: '#FFB020',
  danger: '#FF5C5C',
  dangerInk: '#0B0E11',
  info: '#58B8FF',
};
const light: Theme = {
  bg: '#F5F2EC',
  surface: '#FFFFFF',
  ink: '#12171C',
  muted: '#5B6470',
  line: 'rgba(11,14,17,0.08)',
  controlLine: 'rgba(11,14,17,0.50)',
  accent: '#B86A00',
  accentText: '#965500',
  accentInk: '#0B0E11',
  success: '#0B7A45',
  warning: '#8A5000',
  danger: '#C42B2B',
  dangerInk: '#FFFFFF',
  info: '#0B6BB0',
};
/** Navigation, recording, SOS, crash: the same by day and by night, and no faint text. */
const ride: Theme = { ...dark, muted: '#C7D0D8' };

export const themes = { dark, light, ride };
export type ThemeName = keyof typeof themes;

export interface Glass {
  fill: string;
  /** without blur, or when the person asks for less transparency */
  solid: string;
  blur: number;
  saturate: number;
  border: string;
  highlight: string | null;
}
const DARK_EDGE = { border: 'rgba(255,255,255,0.12)', highlight: 'rgba(255,255,255,0.08)' };
const LIGHT_EDGE = { border: 'rgba(11,14,17,0.08)', highlight: null };

export const glass = {
  /** over photos (with a scrim) and drawings */
  dark: {
    fill: 'rgba(22,27,32,0.55)',
    solid: 'rgba(22,27,32,0.92)',
    blur: 24,
    saturate: 1.4,
    ...DARK_EDGE,
  },
  light: {
    fill: 'rgba(255,255,255,0.62)',
    solid: 'rgba(255,255,255,0.92)',
    blur: 20,
    saturate: 1,
    ...LIGHT_EDGE,
  },
  /** riding screens */
  hud: {
    fill: 'rgba(11,14,17,0.85)',
    solid: 'rgba(11,14,17,0.92)',
    blur: 14,
    saturate: 1,
    border: 'rgba(255,255,255,0.16)',
    highlight: null,
  },
  /** hud by day, for what floats over the live map */
  mapLight: {
    fill: 'rgba(255,255,255,0.85)',
    solid: 'rgba(255,255,255,0.92)',
    blur: 14,
    saturate: 1,
    border: 'rgba(11,14,17,0.16)',
    highlight: null,
  },
} satisfies Record<string, Glass>;

/** Between a photo and glass, so that text on the glass can be read over any photo. */
export const scrim = { dark: 'rgba(11,14,17,0.60)', light: 'rgba(245,242,236,0.60)' };

/** [size, line height, weight] */
export const type = {
  display: [32, 40, 700],
  h1: [24, 32, 700],
  h2: [20, 28, 700],
  body: [15, 26, 400],
  caption: [13, 20, 500],
  rideHuge: [56, 64, 700],
  rideTitle: [28, 40, 700],
  rideBody: [20, 32, 500],
} as const;
export type TypeName = keyof typeof type;

export const space = [4, 8, 12, 16, 24, 32, 48, 64] as const;
export const radius = { control: 12, card: 20, glass: 24, sheet: 28 } as const;
/** px on the web, dp in the app */
export const target = { app: 64, ride: 80, web: 48, admin: 40 } as const;
export const motion = { fast: 180, sheet: 240 } as const;
/** solid cards only, by day; at night a `line` does it */
export const elevation = '0 8px 24px rgba(11,14,17,0.12)';
