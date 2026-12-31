import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { composite, contrast, glass, themes } from '@ride/ui';
import type { MyBusiness, SearchAnswer } from '@ride/shared';
import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { API_URL } from '../../playwright.config';
import { asStaff, logIn, newPhone, ok, watch } from './helpers';

/**
 * What docs/design/DESIGN.md promises, on every page and in both themes. Photographs go to
 * test-results/design. The colours themselves are tested in packages/ui.
 */
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

interface Seen {
  text: string;
  ink: string;
  size: number;
  /** what lies behind it, the lowest first; null = a map or a photo, which can have any colour */
  layers: (string | null)[];
}
/** All text on the page with its colour and everything that is painted behind it. */
const readText = (page: Page) =>
  page.evaluate(() => {
    const seen: Seen[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode.textContent!.trim();
      const el = walk.currentNode.parentElement!;
      const box = el.getBoundingClientRect();
      if (!text || el.closest('script,style,noscript,option,.sr-only,.maplibregl-canvas-container'))
        continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true }) || box.width < 2) continue;
      const layers: Seen['layers'] = [];
      for (let at: Element | null = el; at; at = at.parentElement) {
        const css = getComputedStyle(at);
        if (css.backgroundColor !== 'rgba(0, 0, 0, 0)') layers.unshift(css.backgroundColor);
        if (/^rgb\(/.test(css.backgroundColor)) break;
        if (at.matches('[data-over]')) {
          layers.unshift(null);
          break;
        }
      }
      const css = getComputedStyle(el);
      seen.push({
        text: text.slice(0, 40),
        ink: css.color,
        size: parseFloat(css.fontSize),
        layers,
      });
    }
    return seen;
  });
const worst = ({ ink, layers }: Seen) =>
  Math.min(
    ...['rgb(0,0,0)', 'rgb(255,255,255)'].map((any) => {
      const under = composite(...layers.map((l) => l ?? any));
      return contrast(composite(under, ink), under);
    }),
  );

/** `dark`: the page is always dark, whatever the visitor's system says */
async function look(page: Page, path: string, { dark = false } = {}) {
  const parts = path.replace(/[?].*/, '').split('/').filter(Boolean);
  // the last part of an address with an id says nothing
  const name = parts.map((p) => (/\d/.test(p) || p === trip ? 'one' : p)).join('-') || 'home';
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const map = page.locator('[data-testid=map],[data-testid=line-map],[data-testid=point-map]');
    if (await map.count())
      await expect(map.first()).toHaveAttribute(name === 'map' ? 'data-state' : 'data-ready', /./);
    const where = `${path} ${scheme}`;
    const theme = themes[dark ? 'dark' : scheme];
    await expect(page.locator('body'), where).toHaveCSS('background-color', rgb(theme.bg));
    const text = await readText(page);
    expect(text.length, where).toBeGreaterThan(5);
    const bad = (list: Seen[]) =>
      list.map((s) => `${s.text} (${worst(s).toFixed(1)}, ${s.size}px)`);
    expect(bad(text.filter((s) => worst(s) < 4.5)), `${where}: contrast`).toEqual([]);
    expect(bad(text.filter((s) => s.size < 13)), `${where}: too small`).toEqual([]);
    expect(
      text.filter((s) => /[★☆×✕✓→←▲▼]|\p{Extended_Pictographic}/u.test(s.text.replace('©', ''))),
      `${where}: characters as icons`,
    ).toEqual([]);
    const low = await page
      .locator('button:visible,summary:visible,select:visible,textarea:visible,nav a:visible')
      .evaluateAll((all) =>
        all
          .filter((e) => e.getBoundingClientRect().height < 47.5)
          .map((e) => e.outerHTML.slice(0, 90)),
      );
    expect(low, `${where}: hard to hit`).toEqual([]);
    await page.screenshot({ path: `test-results/design/${name}-${scheme}.png`, fullPage: true });
    await page.setViewportSize({ width: 360, height: 760 });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, `${where}: past the edge`).toBeLessThanOrEqual(360);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload(); // a map stays at the zoom it started with
    await page.evaluate(() => document.fonts.ready);
    if (await map.count()) await page.waitForTimeout(700); // for the picture only
    await page.screenshot({ path: `test-results/design/${name}-${scheme}-desktop.png` });
    await page.setViewportSize({ width: 412, height: 839 });
  }
}

const run = Date.now().toString(36);
let staff: APIRequestContext;
let trip = '';
let place = '';
test.beforeAll(async () => {
  staff = await asStaff('EDITOR');
  const found = await ok<SearchAnswer>(
    await staff.get(`/search?q=${encodeURIComponent('ماسوله')}`),
  );
  place = found.hits.find((h) => h.kind === 'place')!.id;
  const waypoints = [
    { lat: 37.28, lon: 49.58 },
    { lat: 37.15, lon: 48.99 },
  ];
  const plan = await ok<{ planId: string }>(
    await staff.post('/trips/plan', { data: { waypoints } }),
  );
  const saved = randomUUID();
  await ok(await staff.put(`/trips/${saved}`, { data: { planId: plan.planId, title: 'رشت' } }));
  trip = (await ok<{ slug: string }>(await staff.post(`/trips/${saved}/share`))).slug;
});
test.afterAll(() => staff.dispose());

test('the pages for everybody', async ({ page }) => {
  test.setTimeout(300_000);
  await look(page, '/', { dark: true });
  const pages = ['/map', '/routes', '/routes/fuman-masuleh', '/plan', '/terms', '/account/login'];
  for (const path of [...pages, '/search?q=ماسوله', `/places/${place}`, `/t/${trip}`])
    await look(page, path);
  await look(page, '/nothing-here');
});

test('the pages behind the login, the panel of a business included', async ({ page }) => {
  test.setTimeout(300_000);
  const boss = await asStaff('BOSS');
  const pack = { name: `نما ${run}`, days: 7, priceToman: 450_000, active: true };
  const packageId = (
    await ok<{ id: string }>(await boss.post('/admin/sponsorship/packages', { data: pack }))
  ).id;
  const bad = watch(page);
  await page.goto('/account/login?next=/account');
  await logIn(page, newPhone());
  await expect(page.getByTestId('account-phone')).toBeVisible();
  await look(page, '/account');
  await look(page, '/business');

  const token = (await page.context().cookies()).find((c) => c.name === 'web_at')!.value;
  const api = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { authorization: `Bearer ${token}` },
  });
  const mine = async () => (await ok<MyBusiness>(await api.get('/business'))).business!;
  await ok(await api.put('/business', { data: { name: `ب ${run}`, contactPhone: '021-5550106' } }));
  const decide = { status: 'approved' };
  await ok(await boss.post(`/admin/businesses/${(await mine()).id}/status`, { data: decide }));
  const fields = {
    categoryKey: 'restaurant',
    name: `نما ${run}`,
    lat: 32.4 + Math.random() / 10,
    lon: 56.4 + Math.random() / 10,
    address: null,
    phone: '021-5550107',
    openingHours: null,
  };
  const proof = { kind: 'phone', number: '021-5550107' };
  await ok(await api.post('/business/claims', { data: { kind: 'new', proof, fields } }));
  const claim = (await mine()).claims[0]!;
  await look(page, `/business/claims/${claim.id}`);
  const { items } = await ok<{ items: { version: string }[] }>(
    await boss.get(`/admin/place-claims?id=${claim.id}`),
  );
  await ok(
    await boss.post(`/admin/place-claims/${claim.id}/decision`, {
      data: { decision: 'approved', version: items[0]!.version },
    }),
  );
  const own = (await mine()).places[0]!.id;
  await page.goto('/business/sponsorship/new');
  await page.getByRole('radio', { name: new RegExp(pack.name) }).check();
  await page.getByLabel('متن کنار نشان').fill('چای تازه');
  await page.getByRole('button', { name: 'ادامه' }).click();
  await expect(page.getByTestId('campaign-status')).toBeVisible();
  const campaign = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'رفتن به پرداخت' }).click();
  await expect(page).toHaveURL(/\/business\/pay\//);
  const pay = new URL(page.url()).pathname;
  for (const path of [
    '/business',
    '/business/new',
    '/business/claim',
    `/business/places/${own}`,
    '/business/sponsorship',
    '/business/sponsorship/new',
    campaign,
    pay,
  ])
    await look(page, path);
  expect(bad).toEqual([]);
  await boss.put(`/admin/sponsorship/packages/${packageId}`, { data: { ...pack, active: false } });
  await boss.delete(`/admin/places/${own}`);
  await api.dispose();
  await boss.dispose();
});

test('the bar on the map is glass, and nearly solid for people who ask for that', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/map');
  const bar = page.locator('header > div').first();
  const spaced = (c: string) => c.replace(/,/g, ', ').replace(/0(?=\)$)/, '');
  await expect(bar).toHaveCSS('background-color', spaced(glass.hud.fill));
  const cdp = await page.context().newCDPSession(page);
  const features = [{ name: 'prefers-reduced-transparency', value: 'reduce' }];
  await cdp.send('Emulation.setEmulatedMedia', { features });
  await expect(bar).toHaveCSS('background-color', spaced(glass.hud.solid));
  await expect(bar).toHaveCSS('backdrop-filter', 'none');
});

test('with a mouse every filter of the map is in reach', async ({ page }) => {
  for (const width of [768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/map');
    const cut = await page
      .getByRole('group', { name: 'دسته‌ی مکان' })
      .evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(cut, `${width}`).toBeLessThanOrEqual(0);
  }
});

test('nothing moves for people who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/map', '/plan']) {
    await page.goto(path);
    const moving = await page.locator('body *').evaluateAll((all) =>
      all
        .filter((e) => !e.closest('.maplibregl-map'))
        .map((e) => getComputedStyle(e))
        .filter((c) => parseFloat(c.transitionDuration) > 0.01 && c.transitionProperty !== 'all')
        .map((c) => c.transitionProperty),
    );
    expect(moving, path).toEqual([]);
  }
});

test('no page has a colour of its own', () => {
  const src = join(import.meta.dirname, '../../src');
  const own =
    /#[0-9a-f]{3,8}\b(?=['";),\s])|\b(?:bg|text|border|stroke|fill|ring)-(?:white|black|(?:red|amber|green|zinc|gray|slate|stone|blue|orange)-\d+)\b/gi;
  const found = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .flatMap((f) => (readFileSync(join(src, f), 'utf8').match(own) ?? []).map((c) => `${f}: ${c}`));
  expect(found).toEqual([]);
});
