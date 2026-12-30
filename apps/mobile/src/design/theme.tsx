import { themes, type, type Theme, type ThemeName, type TypeName } from '@ride/ui';
import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme, type TextStyle } from 'react-native';

/** The new look (docs/design/DESIGN.md). Screens move to it in D3; until then `src/theme` is in use. */

const ThemeContext = createContext<ThemeName | null>(null);

export const themeOf = (scheme: string | null | undefined): 'light' | 'dark' =>
  scheme === 'light' ? 'light' : 'dark';

/** Without a name the phone decides. Riding screens give 'ride'. */
export function ThemeProvider({ name, children }: { name?: ThemeName; children: ReactNode }) {
  const scheme = useColorScheme();
  return <ThemeContext value={name ?? themeOf(scheme)}>{children}</ThemeContext>;
}

export function useTheme(): { name: ThemeName; t: Theme } {
  const name = useContext(ThemeContext);
  const scheme = useColorScheme();
  const n = name ?? themeOf(scheme);
  return { name: n, t: themes[n] };
}

/** The map knows only day and night. */
export const useMapTheme = () => (useTheme().name === 'light' ? 'light' : 'dark');

const FONT = { 400: 'Vazirmatn-Regular', 500: 'Vazirmatn-Medium', 700: 'Vazirmatn-Bold' } as const;

/** Riding text also needs `maxFontSizeMultiplier={RIDE_TEXT_MAX}`. */
export const RIDE_TEXT_MAX = 1.3;
export function textStyle(t: Theme, name: TypeName) {
  const [fontSize, lineHeight, weight] = type[name];
  return { fontFamily: FONT[weight], fontSize, lineHeight, color: t.ink } satisfies TextStyle;
}
