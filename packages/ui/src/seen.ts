import { composite, contrast } from './contrast';

/** For browser tests: the text a page shows, with the colours the browser really used. */
export interface Seen {
  text: string;
  ink: string;
  size: number;
  /** what lies behind it, the lowest first; null = a map or a photo, which can have any colour */
  layers: (string | null)[];
}

/** Runs inside the page (`page.evaluate(readText)`), so it can use nothing from outside. */
export function readText(): Seen[] {
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  /** every way to write a colour, color-mix() too, as rgba() */
  const rgba = (css: string) => {
    if (css.startsWith('rgb')) return css;
    dot.clearRect(0, 0, 1, 1);
    dot.fillStyle = css;
    dot.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data;
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a! / 255})`;
  };
  const seen: Seen[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent!.trim();
    const el = walk.currentNode.parentElement!;
    if (!text || el.closest('script,style,noscript,option,.sr-only,.maplibregl-canvas-container'))
      continue;
    if (
      !el.checkVisibility({ checkVisibilityCSS: true }) ||
      el.getBoundingClientRect().width < 2 ||
      // WCAG leaves controls out that can't be used at the moment
      el.closest(':disabled')
    )
      continue;
    const layers: Seen['layers'] = [];
    for (let at: Element | null = el; at; at = at.parentElement) {
      const colour = rgba(getComputedStyle(at).backgroundColor);
      if (colour !== 'rgba(0, 0, 0, 0)') layers.unshift(colour);
      if (/^rgb\(/.test(colour)) break;
      if (at.matches('[data-over]')) {
        layers.unshift(null);
        break;
      }
    }
    const css = getComputedStyle(el);
    seen.push({
      text: text.slice(0, 40),
      ink: rgba(css.color),
      size: parseFloat(css.fontSize),
      layers,
    });
  }
  return seen;
}

/** The contrast of a text over the worst that can lie behind it. */
export const worstContrast = ({ ink, layers }: Seen) =>
  Math.min(
    ...['rgb(0,0,0)', 'rgb(255,255,255)'].map((any) => {
      const under = composite(...layers.map((l) => l ?? any));
      return contrast(composite(under, ink), under);
    }),
  );

/** what is wrong with it, in words for the test's report */
export function faults(seen: Seen[]) {
  const say = (list: Seen[]) =>
    list.map((s) => `${s.text} (${worstContrast(s).toFixed(1)}, ${s.size}px)`);
  return {
    contrast: say(seen.filter((s) => worstContrast(s) < 4.5)),
    small: say(seen.filter((s) => s.size < 13)),
    charactersAsIcons: seen
      .filter((s) => /[★☆×✕✓→←▲▼]|\p{Extended_Pictographic}/u.test(s.text.replace('©', '')))
      .map((s) => s.text),
  };
}

/** The colours a source file writes itself instead of taking them from this package. */
export const ownColours = (source: string): string[] =>
  source.match(
    /#[0-9a-f]{3,8}\b(?=['";),\s])|\b(?:bg|text|border|stroke|fill|ring)-(?:white|black|(?:red|amber|emerald|green|zinc|gray|slate|stone|blue|orange)-\d+)\b/gi,
  ) ?? [];
