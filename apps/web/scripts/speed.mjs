/* global window, performance, PerformanceObserver -- parts of it run in the page */
/**
 * How fast is a page, before and after a change? Loads each page as a slow phone does (processor 4×
 * slower, 1.6 Mbit/s, 150 ms) from two running production builds, in turns, and prints the medians.
 *   node scripts/speed.mjs http://localhost:3211 http://localhost:3201 / /map
 *   STATE=state.json: the cookies of someone who is signed in (Playwright's storageState)
 * CLS, FCP and LCP are the browser's own numbers; kB is what came over the wire.
 */
import { chromium } from '@playwright/test';

const [before, after, ...paths] = process.argv.slice(2);
const RUNS = Number(process.env.RUNS ?? 3);
const browser = await chromium.launch();

async function load(url) {
  const context = await browser.newContext({
    viewport: { width: 412, height: 839 },
    storageState: process.env.STATE,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 1.6e6 / 8,
    uploadThroughput: 750e3 / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const type = new Map();
  const kb = { Script: 0, Stylesheet: 0, all: 0 };
  const failed = [];
  cdp.on('Network.responseReceived', (e) => {
    type.set(e.requestId, e.type);
    if (e.response.status >= 400) failed.push(`${e.response.status} ${e.response.url}`);
  });
  page.on('pageerror', (e) => failed.push(e.message));
  cdp.on('Network.loadingFinished', (e) => {
    kb.all += e.encodedDataLength / 1024;
    const t = type.get(e.requestId);
    if (t in kb) kb[t] += e.encodedDataLength / 1024;
  });
  await page.addInitScript(() => {
    window.seen = { cls: 0, lcp: 0, blocked: 0 };
    const on = (type, f) =>
      new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, buffered: true });
    on('layout-shift', (e) => e.hadRecentInput || (window.seen.cls += e.value));
    on('largest-contentful-paint', (e) => (window.seen.lcp = e.startTime));
    on('longtask', (e) => (window.seen.blocked += e.duration - 50));
  });
  const res = await page.goto(url, { waitUntil: 'networkidle' });
  if (!res.ok() || new URL(page.url()).pathname !== new URL(url).pathname)
    throw new Error(`${url} → ${res.status()} ${page.url()}`);
  // a page whose script did not arrive looks fast
  if (failed.length) throw new Error(`${url}: ${failed.join(', ')}`);
  const seen = await page.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime,
    ...window.seen,
  }));
  await context.close();
  return { js: kb.Script, css: kb.Stylesheet, kb: kb.all, ...seen };
}

const median = (all) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)];
const table = {};
for (const path of paths) {
  const runs = { before: [], after: [] };
  // fills the server's caches
  await Promise.all([fetch(before + path), fetch(after + path)]);
  for (let i = 0; i < RUNS; i++) {
    runs.before.push(await load(before + path));
    runs.after.push(await load(after + path));
  }
  for (const [when, all] of Object.entries(runs))
    table[`${path} ${when}`] = Object.fromEntries(
      Object.keys(all[0]).map((k) => [
        k,
        Number(median(all.map((r) => r[k])).toFixed(k === 'cls' ? 3 : 0)),
      ]),
    );
}
await browser.close();
console.table(table);
