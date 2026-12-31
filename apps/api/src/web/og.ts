import { svgPath, t } from '@ride/shared';
import { contour, CONTOUR_SIZE, icons, svgText, themes, type IconName } from '@ride/ui';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/**
 * The picture a messenger shows next to a link, 1200 × 630. Pango (inside sharp) shapes the Persian;
 * the font is a file of ours. Nothing in it is a photo, so it can't be mistaken for one.
 */
const [W, H, PAD] = [1200, 630, 64];
const { bg, surface, ink, muted, accent } = themes.dark;
const font = (weight: 'Bold' | 'Regular') =>
  fileURLToPath(new URL(`../../assets/fonts/Vazirmatn-${weight}.ttf`, import.meta.url));
const esc = (s: string) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

async function text(
  s: string,
  size: number,
  color: string,
  weight: 'Bold' | 'Regular',
  maxH: number,
) {
  const { data, info } = await sharp({
    text: {
      // the mark in front makes a name in Latin letters sit on the right as well
      text: `<span foreground="${color}">\u200f${esc(s)}</span>`,
      font: `Vazirmatn ${weight} ${size}`,
      fontfile: font(weight),
      width: Math.round(W * 0.56),
      wrap: 'word-char',
      rgba: true,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });
  // a very long name is cut, not shrunk until nobody can read it
  const height = Math.min(info.height, maxH);
  return {
    input:
      height < info.height
        ? await sharp(data).extract({ left: 0, top: 0, width: info.width, height }).toBuffer()
        : data,
    height,
    width: info.width,
  };
}

export async function ogImage(o: {
  title: string;
  facts: string;
  /** [lon, lat] of a route */
  line?: readonly (readonly [number, number])[];
  /** of a category, for a place */
  icon?: string;
}): Promise<Buffer> {
  const art = 340;
  const shrink = Math.cos(((o.line?.[0]?.[1] ?? 0) * Math.PI) / 180);
  const drawing = o.line
    ? `<path d="${svgPath(
        o.line.map((p) => p[0] * shrink),
        o.line.map((p) => p[1]),
        art,
        art,
        true,
      )}" fill="none" stroke="${accent}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>`
    : `<g transform="translate(60 60) scale(${220 / 24})">${svgText(
        icons[o.icon && o.icon in icons ? (o.icon as IconName) : 'pin'],
        [24, 24],
        1,
        { ink: accent, accent, paper: surface },
      ).replace('<svg ', '<svg width="24" height="24" ')}</g>`;
  const [cw, ch] = CONTOUR_SIZE;
  const background = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<rect width="${W}" height="${H}" fill="${bg}"/>
<path d="${contour}" transform="scale(${Math.max(W / cw, H / ch)})" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.06"/>
<rect x="${PAD - 24}" y="121" width="${art + 48}" height="${art + 48}" rx="40" fill="${surface}" stroke="${ink}" stroke-opacity="0.1"/>
<g transform="translate(${PAD} 145)">${drawing}</g></svg>`;
  const [brand, title, facts] = await Promise.all([
    text(t('app.name'), 34, accent, 'Bold', 90),
    text(o.title, 52, ink, 'Bold', 260),
    text(o.facts, 30, muted, 'Regular', 130),
  ]);
  let y = 110;
  return sharp(Buffer.from(background))
    .composite(
      [brand, title, facts].map(({ input, height, width }) => {
        const top = y;
        y += height + 36;
        return { input, top, left: Math.round(W - PAD - width) };
      }),
    )
    .png()
    .toBuffer();
}
