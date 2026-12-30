/** `ink` and `accent` are the only colours; `paper` covers what lies behind. */
export type Tone = 'ink' | 'accent' | 'paper';
export type Attrs = Readonly<Record<string, string | number>> & {
  readonly stroke?: Tone | 'none';
  readonly fill?: Tone | 'none';
};
/** SVG as data, so that the web and React Native draw the same thing. */
export type Shape = readonly [
  tag: 'path' | 'circle' | 'ellipse' | 'rect' | 'line' | 'polyline' | 'polygon' | 'g',
  attrs: Attrs,
  children?: readonly Shape[],
];

/** For files: the same shapes as text. */
export function svgText(
  shapes: readonly Shape[],
  [w, h]: readonly [number, number],
  strokeWidth: number,
  colours: Record<Tone, string>,
): string {
  const draw = ([tag, attrs, children]: Shape): string => {
    const text = Object.entries(attrs)
      .map(([k, v]) => {
        const name = k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
        return ` ${name}="${v in colours ? colours[v as Tone] : v}"`;
      })
      .join('');
    return children ? `<${tag}${text}>${children.map(draw).join('')}</${tag}>` : `<${tag}${text}/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke="${colours.ink}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">\n${shapes
    .map((s) => `  ${draw(s)}\n`)
    .join('')}</svg>\n`;
}
