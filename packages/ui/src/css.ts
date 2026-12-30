import {
  elevation,
  glass,
  motion,
  radius,
  scrim,
  themes,
  type,
  type Glass,
  type Theme,
} from './tokens';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const colours = (t: Theme) => Object.entries(t).map(([k, v]) => [`--ui-${kebab(k)}`, v] as const);
const glassVars = (name: string, g: Glass) =>
  [
    [`--ui-${name}-fill`, g.fill],
    [`--ui-${name}-solid`, g.solid],
    [`--ui-${name}-blur`, `blur(${g.blur}px) saturate(${g.saturate * 100}%)`],
    [`--ui-${name}-border`, g.border],
    [`--ui-${name}-top`, g.highlight ? `inset 0 1px 0 ${g.highlight}` : 'none'],
  ] as const;

const DAY = [
  ...colours(themes.light),
  ...glassVars('glass', glass.light),
  ...glassVars('map', glass.mapLight),
  ['--ui-scrim', scrim.light],
  ['--ui-elevation', elevation],
] as const;
const NIGHT = [
  ...colours(themes.dark),
  ...glassVars('glass', glass.dark),
  ...glassVars('map', glass.hud),
  ['--ui-scrim', scrim.dark],
  // a shadow can't be seen at night: a line instead
  ['--ui-elevation', `0 0 0 1px ${themes.dark.line}`],
] as const;

const block = (selector: string, vars: readonly (readonly [string, string])[], indent = '') =>
  `${indent}${selector} {\n${vars.map(([k, v]) => `${indent}  ${k}: ${v};\n`).join('')}${indent}}\n`;

const glassUtility = (utility: string, v: string) => `@utility ${utility} {
  border: 1px solid var(--ui-${v}-border);
  border-radius: ${radius.glass}px;
  background-color: var(--ui-${v}-solid);
  @supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
    background-color: var(--ui-${v}-fill);
    -webkit-backdrop-filter: var(--ui-${v}-blur);
    backdrop-filter: var(--ui-${v}-blur);
    box-shadow: var(--ui-${v}-top);
  }
  @media (prefers-reduced-transparency: reduce), (forced-colors: active) {
    background-color: var(--ui-${v}-solid);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
`;

/**
 * theme.css, for Tailwind 4. The theme follows the system; `data-theme` on an element fixes it for
 * everything inside. A preference that isn't set counts as light in browsers, so "dark when there
 * is no preference" is written as "light only when asked for".
 */
export const themeCss =
  (): string => `/* Generated from src/tokens.ts by "vitest run -u". Don't edit. */
${block(':root', NIGHT)}@media (prefers-color-scheme: light) {
${block(':root', DAY, '  ')}}
${block("[data-theme='light']", [['color-scheme', 'light'], ...DAY])}${block("[data-theme='dark']", [['color-scheme', 'dark'], ...NIGHT])}${block("[data-theme='ride']", [['color-scheme', 'dark'], ...NIGHT, ...colours(themes.ride)])}
@theme inline {
${Object.keys(themes.dark)
  .map((k) => `  --color-${kebab(k)}: var(--ui-${kebab(k)});\n`)
  .join('')}${Object.entries(type)
    .map(
      ([k, [size, line, weight]]) =>
        `  --text-${kebab(k)}: ${size / 16}rem;\n  --text-${kebab(k)}--line-height: ${line / 16}rem;\n  --text-${kebab(k)}--font-weight: ${weight};\n`,
    )
    .join('')}${Object.entries(radius)
    .map(([k, v]) => `  --radius-${k}: ${v}px;\n`)
    .join('')}  --shadow-card: var(--ui-elevation);
  --ease-ui: ease-out;
}

${glassUtility('glass', 'glass')}
/* over the live map */
${glassUtility('glass-map', 'map')}
/* between a photo and glass */
@utility scrim {
  background-color: var(--ui-scrim);
}
@utility ui-press {
  transition-duration: ${motion.fast}ms;
  transition-timing-function: ease-out;
  @media (prefers-reduced-motion: reduce) {
    transition-duration: 0s;
  }
}
@utility ui-sheet {
  transition-duration: ${motion.sheet}ms;
  transition-timing-function: ease-out;
  @media (prefers-reduced-motion: reduce) {
    transition-duration: 0s;
  }
}
`;
