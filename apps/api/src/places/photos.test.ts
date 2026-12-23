import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { normaliseUpload } from './photos';

/**
 * A phone photo as phones store it: landscape pixels plus EXIF Orientation=6 ("rotate 90° CW to
 * display"). Left half red, right half blue, so the result shows whether it was turned upright.
 */
async function rotatedPhonePhoto(): Promise<Buffer> {
  const half = (r: number, b: number) =>
    sharp({ create: { width: 200, height: 200, channels: 3, background: { r, g: 0, b } } })
      .png()
      .toBuffer();
  return sharp({ create: { width: 400, height: 200, channels: 3, background: '#000' } })
    .composite([
      { input: await half(255, 0), left: 0, top: 0 },
      { input: await half(0, 255), left: 200, top: 0 },
    ])
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

const pixel = async (img: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return { r: data[i]!, b: data[i + 2]! };
};

describe('normaliseUpload orientation', () => {
  it('turns an EXIF-rotated phone photo upright, then drops the orientation tag', async () => {
    const input = await rotatedPhonePhoto();
    expect((await sharp(input).metadata()).orientation).toBe(6); // the fixture really is rotated

    const out = await normaliseUpload(input);
    expect([out.width, out.height]).toEqual([200, 400]); // portrait, as the phone showed it
    const meta = await sharp(out.jpeg).metadata();
    expect([meta.width, meta.height]).toEqual([200, 400]);
    expect(meta.orientation).toBeUndefined(); // no tag left that a viewer would apply twice
    expect(meta.exif).toBeUndefined();

    // 90° clockwise: the left (red) half is now on top, the right (blue) half at the bottom
    const top = await pixel(out.jpeg, 100, 50);
    const bottom = await pixel(out.jpeg, 100, 350);
    expect(top.r).toBeGreaterThan(200);
    expect(top.b).toBeLessThan(60);
    expect(bottom.b).toBeGreaterThan(200);
    expect(bottom.r).toBeLessThan(60);
  });
});
