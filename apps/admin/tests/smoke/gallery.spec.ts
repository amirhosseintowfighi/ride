import { glass, icons, illustrations, themes } from '@ride/ui';
import { expect, test } from '@playwright/test';

/** «rgba(22,27,32,0.55)» as the browser writes it */
const spaced = (c: string) => c.replace(/,/g, ', ').replace(/0(?=\)$)/, '');
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

test('the gallery shows every part of the design, in the theme of the system', async ({ page }) => {
  const blocked: string[] = [];
  page.on('pageerror', (e) => blocked.push(e.message));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/gallery');
  const main = page.getByTestId('gallery');
  await expect(main).toHaveCSS('background-color', rgb(themes.dark.bg));
  await expect(page.getByTestId('icon')).toHaveCount(Object.keys(icons).length);
  await expect(page.getByTestId('illustration')).toHaveCount(Object.keys(illustrations).length);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(main).toHaveCSS('background-color', rgb(themes.light.bg));
  await page.goto('/gallery?theme=dark');
  await expect(main).toHaveCSS('background-color', rgb(themes.dark.bg));
  // nothing runs past the edge of a phone
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(blocked).toEqual([]);
});

test('glass turns nearly solid for people who ask for less transparency', async ({ page }) => {
  await page.goto('/gallery?theme=dark');
  const card = page.getByTestId('glass');
  await expect(card).toHaveCSS('background-color', spaced(glass.dark.fill));
  await expect(card).toHaveCSS('backdrop-filter', 'blur(24px) saturate(1.4)');
  await expect(page.getByTestId('glass-map')).toHaveCSS('background-color', spaced(glass.hud.fill));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }],
  });
  await expect(card).toHaveCSS('background-color', spaced(glass.dark.solid));
  await expect(card).toHaveCSS('backdrop-filter', 'none');
});
