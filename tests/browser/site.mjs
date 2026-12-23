// npm run test:browser   Opens the site in Chrome and checks what unit tests can't see.
// Needs Chrome and: npm install --no-save playwright   (CHROME_PATH picks another Chrome or Chromium)
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
let server, browser, base;

before(async () => {
  server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace(/\/$/, '/index.html');
    try {
      const body = await readFile(ROOT + path.slice(1));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.close(); });

/** Runs `steps` on a page of the site with other hosts blocked; any script error fails the test. */
async function visit(hash, steps) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await context.route((url) => !url.href.startsWith(base), (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + hash);
    await page.waitForSelector('#view h1');
    await steps(page);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}
const heading = (page) => page.locator('#view h1').first().innerText();

test('every page opens', async () => {
  for (const hash of ['', '#/records', '#/games', '#/game/tmuf', '#/players', '#/player/kimura', '#/stats', '#/search?q=a08', '#/about', '#/checks', '#/map/tmnf/a01']) {
    await visit(hash, async (page) => assert.doesNotMatch(await heading(page), /not found|could not be loaded/i, hash));
  }
});

test('"Skip to content" keeps the page and moves focus to it', () => visit('#/games', async (page) => {
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'view');
  assert.equal(await heading(page), 'Games');
  assert.ok(page.url().endsWith('#/games'));
}));

for (const [hash, form] of [['#/records', '#filters'], ['#/players', '#pfilter']]) {
  const box = `${form} [name=q]`;

  test(`${hash}: a link clicked right after typing opens`, () => visit(hash, async (page) => {
    await page.locator(box).pressSequentially('kim');
    await page.click('.nav a[href="#/stats"]');
    await page.waitForTimeout(500); // longer than the filter's delay
    assert.equal(await heading(page), 'Statistics');
    assert.ok(page.url().endsWith('#/stats'));
  }));

  test(`${hash}: typing filters the list and keeps the highlighted suggestion`, () => visit(hash, async (page) => {
    const rows = page.locator('#results tbody tr');
    const all = await rows.count();
    await page.locator(box).pressSequentially(hash === '#/records' ? 'a08' : 'kim');
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction((n) => document.querySelectorAll('#results tbody tr').length < n, all);
    assert.equal(await page.locator(`${form} [aria-selected=true]`).count(), 1);
    await page.keyboard.press('Escape');
    await page.locator('#results tbody a').first().click(); // the click after typing must not be swallowed either
    await page.waitForFunction(() => /^#\/(map|player)\//.test(location.hash));
  }));
}

test('picking a game updates the results and the category and group lists', () => visit('#/records', async (page) => {
  await page.selectOption('#filters [name=group]', { index: 1 });
  await page.selectOption('#filters [name=game]', 'tms');
  assert.ok(page.url().endsWith('#/records?game=tms'));
  assert.equal(await page.inputValue('#filters [name=group]'), '');
  assert.ok((await page.locator('#filters [name=group] option').allInnerTexts()).includes('Stunt Tracks'));
  assert.match(await page.locator('.count').innerText(), /Clear filters/);
  await page.click('.count a');
  await page.waitForFunction(() => document.querySelector('#filters [name=game]').value === '');
}));
