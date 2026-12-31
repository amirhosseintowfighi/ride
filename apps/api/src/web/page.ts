import { themes, type Theme } from '@ride/ui';

const vars = (t: Theme) =>
  `--bg:${t.bg};--surface:${t.surface};--ink:${t.ink};--muted:${t.muted};--line:${t.controlLine};` +
  `--accent:${t.accent};--link:${t.accentText};--warning:${t.warning};--danger:${t.danger};--on-danger:${t.dangerInk}`;

/** For the two pages the API serves itself: the design (docs/design/DESIGN.md), dark or light like the browser. */
export const pageCss = `:root{color-scheme:light dark;${vars(themes.dark)}}
@media (prefers-color-scheme:light){:root{${vars(themes.light)}}}
body{font-family:Vazirmatn,Tahoma,sans-serif;margin:0 auto;max-width:640px;padding:24px 16px;background:var(--bg);color:var(--ink);line-height:1.8}
h1{font-size:2rem;line-height:1.3;margin:.5rem 0 1rem}h2{font-size:1.25rem;margin:2rem 0 .5rem}
a{color:var(--link);text-underline-offset:4px}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
`;
