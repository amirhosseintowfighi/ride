import { svgPath, t } from '@ride/shared';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/**
 * The picture a messenger shows next to a link, 1200 × 630. Pango (inside sharp) shapes the Persian;
 * the font is a file of ours. Nothing in it is a photo, so it can't be mistaken for one.
 */
const [W, H, PAD] = [1200, 630, 64];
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
  /** [lon, lat] of a route; without it a pin is drawn */
  line?: readonly (readonly [number, number])[];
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
      )}" fill="none" stroke="#c2410c" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>`
    : `<path d="M170 20a110 110 0 0 1 110 110c0 80-110 190-110 190S60 210 60 130A110 110 0 0 1 170 20z" fill="#c2410c"/><circle cx="170" cy="130" r="42" fill="#fff"/>`;
  const background = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<rect width="${W}" height="${H}" fill="#f6f3ec"/><rect y="${H - 14}" width="${W}" height="14" fill="#c2410c"/>
<rect x="${PAD - 24}" y="121" width="${art + 48}" height="${art + 48}" rx="32" fill="#fff"/>
<g transform="translate(${PAD} 145)">${drawing}</g></svg>`;
  const [brand, title, facts] = await Promise.all([
    text(t('app.name'), 34, '#c2410c', 'Bold', 90),
    text(o.title, 52, '#1c1917', 'Bold', 260),
    text(o.facts, 30, '#57534e', 'Regular', 130),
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
