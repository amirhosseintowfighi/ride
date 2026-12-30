type Rgb = readonly [number, number, number];

/** «#RRGGBB» or «rgba(r,g,b,a)» */
function parse(c: string): { rgb: Rgb; a: number } {
  if (c.startsWith('#'))
    return {
      rgb: [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as unknown as Rgb,
      a: 1,
    };
  const n = c.match(/[\d.]+/g)!.map(Number);
  return { rgb: [n[0]!, n[1]!, n[2]!], a: n[3] ?? 1 };
}

/** The colour that results when these lie on top of each other, the lowest first. */
export function composite(...layers: string[]): string {
  const rgb = layers
    .map(parse)
    .reduce<Rgb>(
      (under, { rgb, a }) =>
        rgb.map((v, i) => Math.round(v * a + under[i]! * (1 - a))) as unknown as Rgb,
      [0, 0, 0],
    );
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function luminance(c: string) {
  const [r, g, b] = parse(c).rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2: text needs 4.5, the edge of a control and an icon 3. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
