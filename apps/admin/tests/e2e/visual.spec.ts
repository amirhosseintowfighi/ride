import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { glass, themes } from '@ride/ui';
import { faults, ownColours, readText } from '@ride/ui/seen';
import { expect, test, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.e2e.config';
import { api } from './global-setup';
import { login, riderToken } from './support/login';

/**
 * What docs/design/DESIGN.md promises for the admin, on every page and in both themes. Photographs
 * go to test-results/design. It runs last, so the lists hold what the other tests left behind.
 */
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const CONTROLS =
  'button:visible,summary:visible,select:visible,textarea:visible,input:visible:not([type=checkbox]):not([type=file]),label:has([type=checkbox]):visible,nav a:visible';
const lower = (page: Page, px: number) =>
  page.locator(CONTROLS).evaluateAll(
    (all, min) =>
      all
        // Next's own button in development lives in a shadow root
        .filter((e) => e.getRootNode() === document)
        .filter((e) => e.getBoundingClientRect().height < min)
        .map((e) => e.outerHTML.slice(0, 90)),
    px - 0.5,
  );

async function look(page: Page, path: string, name = path.split('/').filter(Boolean).join('-')) {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const scheme of ['light', 'dark'] as const) {
    const where = `${path} ${scheme}`;
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    for (const d of await page.locator('details > summary').all()) await d.click();
    const map = page.getByTestId('route-map');
    if (await map.count()) await expect(map).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('body'), where).toHaveCSS('background-color', rgb(themes[scheme].bg));
    const text = await page.evaluate(readText);
    expect(text.length, where).toBeGreaterThan(3);
    expect.soft(faults(text), where).toEqual({ contrast: [], small: [], charactersAsIcons: [] });
    expect.soft(await lower(page, 40), `${where}: hard to hit with a mouse`).toEqual([]);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: `test-results/design/${name || 'home'}-${scheme}.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 360, height: 760 });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect.soft(wide, `${where}: past the edge`).toBeLessThanOrEqual(360);
    expect.soft(await lower(page, 48), `${where}: hard to hit with a finger`).toEqual([]);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: `test-results/design/${name || 'home'}-${scheme}-phone.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 800 });
  }
}

// the tests before this one have used up the sign-ins one address may have
test.beforeAll(() => api('dev:reset-rate-limits'));

test('every page of the panel, in both themes', async ({ page }) => {
  test.setTimeout(420_000);
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await look(page, '/login');
  const rider = await riderToken(page, process.env.E2E_VISUAL_RIDER_PHONE!);
  const reported = await page.request.post(`${API_URL}/hazards`, {
    headers: rider,
    data: { id: randomUUID(), type: 'gravel', lat: 36.21, lon: 51.33, reportedAt: new Date() },
  });
  expect(reported.ok(), await reported.text()).toBe(true);
  await login(page, process.env.E2E_VISUAL_PHONE!);
  await expect(page.getByTestId('whoami')).toBeVisible();
  const jobs: [path: string, name?: string][] = [
    ['/'],
    ['/analytics'],
    ['/catalog'],
    ['/catalog/new'],
    ['/places'],
    ['/places/new'],
    ['/places/categories'],
    ['/routes'],
    ['/routes/new'],
    ['/ads'],
    ['/sponsorship'],
    ['/audit'],
    ['/moderation/hazards'],
    ['/users'],
  ];
  for (const [path, states] of [
    ['/moderation', ['pending', 'approved', 'rejected']],
    ['/moderation/reviews', ['pending', 'approved']],
    ['/moderation/replies', ['pending', 'approved']],
    ['/businesses', ['pending', 'approved']],
    ['/claims', ['pending', 'approved']],
    ['/campaigns', ['pending_review', 'active', 'refund', 'ended']],
  ] as const)
    for (const state of states)
      jobs.push([`${path}?state=${state}`, `${path.slice(1).replace('/', '-')}-${state}`]);
  for (const list of ['/catalog', '/places', '/routes']) {
    await page.goto(list);
    const one = await page.locator('tbody a').first().getAttribute('href');
    jobs.push([one!, `${list.slice(1)}-one`]);
  }
  // three at a time, each in a tab of its own
  const next = jobs.values();
  const tabs = await Promise.all([page.context().newPage(), page.context().newPage()]);
  for (const tab of tabs) tab.on('pageerror', (e) => bad.push(e.message));
  await Promise.all(
    [page, ...tabs].map(async (tab) => {
      for (const [path, name] of next) await look(tab, path, name);
    }),
  );
  expect(bad).toEqual([]);
});

test('the side bar is glass, nearly solid for people who ask for that; a phone has a menu', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await login(page, process.env.E2E_VISUAL2_PHONE!);
  const bar = page.getByTestId('sidebar');
  const spaced = (c: string) => c.replace(/,/g, ', ').replace(/0(?=\)$)/, '');
  await expect(bar).toHaveCSS('background-color', spaced(glass.light.fill));
  await expect(page.getByRole('navigation', { name: 'بخش‌ها' }).getByRole('link')).toHaveCount(16);
  await page.goto('/moderation/reviews');
  await expect(bar.locator('[aria-current=page]')).toHaveText('بررسی نظرها');
  const moving = await page.locator('body *').evaluateAll((all) =>
    all
      .filter((e) => e.getRootNode() === document)
      .filter((e) => parseFloat(getComputedStyle(e).transitionDuration) > 0.01)
      .map((e) => e.outerHTML.slice(0, 200)),
  );
  expect(moving).toEqual([]);

  const cdp = await page.context().newCDPSession(page);
  const features = [{ name: 'prefers-reduced-transparency', value: 'reduce' }];
  await cdp.send('Emulation.setEmulatedMedia', { features });
  await expect(bar).toHaveCSS('background-color', spaced(glass.light.solid));
  await expect(bar).toHaveCSS('backdrop-filter', 'none');

  await page.setViewportSize({ width: 360, height: 760 });
  await expect(bar).toHaveCSS('background-color', rgb(themes.light.surface));
  const link = page.getByRole('link', { name: 'کاربران' });
  await expect(link).toBeHidden();
  await page.getByRole('button', { name: 'فهرست' }).click();
  await link.click();
  await expect(page.getByRole('heading', { name: 'کاربران' })).toBeVisible();
  await expect(link).toBeHidden();
});

test('no page of the panel has a colour of its own', () => {
  const src = join(import.meta.dirname, '../../src');
  const found = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .flatMap((f) => ownColours(readFileSync(join(src, f), 'utf8')).map((c) => `${f}: ${c}`));
  expect(found).toEqual([]);
});
