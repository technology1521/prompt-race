// Optional maintainer check. Supply a local Playwright installation and optionally Chromium.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.argv[2] || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'output/playwright');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.argv[3] || undefined, headless: true });
try {
  const context = await browser.newContext({ offline: true, viewport: { width: 1380, height: 930 } });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) requests.push(request.url());
  });
  page.setDefaultTimeout(3500);
  const $ = selector => page.locator(selector);
  const text = selector => $(selector).innerText();
  const screen = name => page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
  await page.goto(pathToFileURL(path.join(root, 'docs/index.html')).href);
  assert.equal(await text('h1'), 'Support inbox');
  assert.deepEqual(await $('mark').allTextContents(), ['30', '14']);
  await screen('preview');
  await $('#next').click();
  assert.equal(await text('h3'), 'ticket-routing');
  assert.match(await text('#detail'), /Got "normal"/);
  await $('#language').click();
  await $('#filter').selectOption('improved');
  assert.equal(await $('.row').count(), 2);
  assert.equal(await text('h3'), 'name-accents');
  await $('#find').fill('周末');
  assert.equal(await text('h3'), '配送时间');
  assert.equal(await text('.status'), '改善');
  await $('#find').fill('no-match-9876');
  assert.equal(await $('.row').count(), 0);
  assert.match(await text('#detail'), /没有匹配/);
  await $('#run').selectOption('1');
  await $('#track button').last().click();
  assert.equal(await text('h3'), 'escalation');
  assert.match(await text('#detail'), /没有保存/);
  assert.match(await text('#stats'), /6\/8/);
  assert.match(await text('#stats'), /—/);
  await $('#run').selectOption('0');
  await $('#track button').first().click();
  for (const width of [1380, 1024, 961, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    for (const lang of ['zh', 'en']) {
      if (await $('html').getAttribute('lang') !== lang) await $('#language').click();
      const scrollWidth = await $('html').evaluate(node => node.scrollWidth);
      assert.ok(scrollWidth <= width + 1, lang + ' viewport ' + width + ', page ' + scrollWidth);
      if (width === 390 && lang === 'zh') await screen('mobile');
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log('Chromium ' + browser.version() + ' verified 12 layouts, comparison, search, filters, navigation and missing values. Zero external requests.');
} finally {
  await browser.close();
}
