import { themes, type, type Theme, type ThemeName, type TypeName } from '@ride/ui';
import { createContext, useContext, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  useColorScheme,
  type ImageStyle,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

/** The look of the app (docs/design/DESIGN.md): everything comes from the tokens in packages/ui. */

/** For stacks: every screen paints its own ground. Four on top of each other cost drawing time. */
export const OWN_GROUND = { backgroundColor: 'transparent' } as const;

const ThemeContext = createContext<ThemeName | null>(null);

export const themeOf = (scheme: string | null | undefined): 'light' | 'dark' =>
  scheme === 'light' ? 'light' : 'dark';

/** Without a name the phone decides. Riding screens give 'ride'. */
export function ThemeProvider({ name, children }: { name?: ThemeName; children: ReactNode }) {
  const scheme = useColorScheme();
  return <ThemeContext value={name ?? themeOf(scheme)}>{children}</ThemeContext>;
}

/** `c`: the colours */
export function useTheme(): { name: ThemeName; c: Theme } {
  const name = useContext(ThemeContext);
  const scheme = useColorScheme();
  const n = name ?? themeOf(scheme);
  return { name: n, c: themes[n] };
}

/** `const useStyles = themed((c) => ({ … }))` beside the component; made once per theme. */
export function themed<S extends Record<string, ViewStyle | TextStyle | ImageStyle>>(
  make: (c: Theme, name: ThemeName) => S,
): () => S {
  const made = new Map<ThemeName, S>();
  return function useThemed() {
    const { name, c } = useTheme();
    if (!made.has(name)) made.set(name, StyleSheet.create(make(c, name)) as S);
    return made.get(name)!;
  };
}

const FONT = { 400: 'Vazirmatn-Regular', 500: 'Vazirmatn-Medium', 700: 'Vazirmatn-Bold' } as const;

export const RIDE_TEXT_MAX = 1.3;
export function textStyle(c: Theme, name: TypeName) {
  const [fontSize, lineHeight, weight] = type[name];
  return { fontFamily: FONT[weight], fontSize, lineHeight, color: c.ink } satisfies TextStyle;
}

/** On a motorcycle nothing is read at 15: the same screen parts get the riding sizes there. */
const RIDING: Partial<Record<TypeName, TypeName>> = {
  display: 'rideHuge',
  h1: 'rideTitle',
  h2: 'rideTitle',
  body: 'rideBody',
};

export type Tone =
  'ink' | 'muted' | 'accentText' | 'success' | 'danger' | 'accentInk' | 'dangerInk';

/** All text of the app. `muted` only on something solid, never on glass. */
export function Txt({
  as = 'body',
  tone = 'ink',
  style,
  ...rest
}: TextProps & { as?: TypeName; tone?: Tone }) {
  const { name, c } = useTheme();
  const size = (name === 'ride' && RIDING[as]) || as;
  return (
    <Text
      maxFontSizeMultiplier={size.startsWith('ride') ? RIDE_TEXT_MAX : undefined}
      {...rest}
      style={[textStyle(c, size), tone !== 'ink' && { color: c[tone] }, style]}
    />
  );
}
