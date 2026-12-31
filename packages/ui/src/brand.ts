import { themes } from './tokens';

/**
 * The mark: the contour lines of a mountain and the road up it. For the launcher icon, the splash
 * and the tab of the browser; made into pictures by brand.test.ts.
 */
const { bg, ink, accent } = themes.dark;

/** dp of an adaptive icon; the system may cut everything outside the middle 66 away */
const SIZE = 108;
const [CX, CY] = [57, 46];

/** a closed line around the summit, wider towards the valley at the bottom left */
function ring(r: number): string {
  const p = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    const k = r * (1 + 0.1 * Math.cos(2 * a + 0.9) + 0.07 * Math.cos(3 * a - 0.6));
    const slip = (r / 60) * 9;
    return [CX - slip + k * Math.cos(a), CY + slip + k * Math.sin(a)] as const;
  });
  return `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
}
const RINGS = [9, 18, 27, 37, 48, 60, 73, 87];
/** comes from beyond the edge, turns twice, and ends at the summit */
const ROAD = 'M22 112C22 92 40 86 57 83C74 80 82 74 76 66C70 58 48 68 42 60C38 54 46 50 51 48';

const doc = (inside: string, frame = `0 0 ${SIZE} ${SIZE}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${frame}" fill="none" stroke-linecap="round" stroke-linejoin="round">${inside}</svg>`;
const paper = `<rect width="${SIZE}" height="${SIZE}" fill="${bg}"/>`;
const hill = (rings = RINGS) =>
  `<g stroke="${ink}" stroke-width="1.2" stroke-opacity=".26">${rings.map((r) => `<path d="${ring(r)}"/>`).join('')}</g>`;
/** the dark edge keeps the road apart from the lines it crosses */
const road = (colour: string, edge?: string) =>
  `${edge ? `<g stroke="${edge}" stroke-width="9"><path d="${ROAD}"/><circle cx="${CX}" cy="${CY}" r="6"/></g>` : ''}<g stroke="${colour}" stroke-width="4.5"><path d="${ROAD}"/><circle cx="${CX}" cy="${CY}" r="6"/></g>`;

export const brand = {
  /** square, for iOS and shops */
  icon: doc(paper + hill() + road(accent, bg)),
  background: doc(paper + hill()),
  foreground: doc(road(accent, bg)),
  /** Android colours this one itself */
  monochrome: doc(road('#FFFFFF')),
  /** on `bg`: the mountain up to its fifth line, where the road comes in */
  splash: doc(
    `<clipPath id="w"><path d="${ring(RINGS[4]!)}"/></clipPath>${hill(RINGS.slice(0, 5))}<g clip-path="url(#w)">${road(accent, bg)}</g>`,
    // the fifth line is a little larger than an icon
    '-8 -5 116 116',
  ),
} as const;
