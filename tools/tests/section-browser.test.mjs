import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test, { after, before } from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.env.SITE_URL || 'http://localhost:6068';
let browser;
before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', headless: true }); });
after(async () => { await browser?.close(); });

async function visit(run, { path = '/', setup = async () => {}, reducedMotion = 'no-preference' } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/__live', route => route.abort());
  await page.route('https://api.github.com/**', route => route.fulfill({ json: {} }));
  try {
    await setup(page);
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.NP?.contentReady && NP.baseReady);
    await run(page);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

async function aligned(page, id) {
  await page.waitForFunction(id => {
    const element = document.getElementById(id);
    return element.hasAttribute('data-render-ready') && Math.abs(element.getBoundingClientRect().top - document.querySelector('#nav').offsetHeight - 10) < 2;
  }, id, { timeout: 8000 });
}

test('fast native scrolling prepares once and returning preserves the complete layout and title animation', async () => {
  await visit(async page => {
    assert.equal(await page.evaluate(() => NP.sections.enabled), true);
    assert.equal(await page.locator('#desktop').getAttribute('data-render-ready'), null);
    assert.equal(await page.locator('#desktop').evaluate(node => getComputedStyle(node).contentVisibility), 'auto');
    await page.evaluate(() => { const node = document.querySelector('#desktop'); NP.scrollTo(node.getBoundingClientRect().top + scrollY - 100, true); });
    await page.waitForFunction(() => NP.sections.isPrepared(document.querySelector('#desktop')) && document.querySelector('#desktop .h2').classList.contains('is-in'));
    await page.evaluate(() => document.fonts.ready);
    const before = await page.locator('#desktop .h2').evaluate(node => ({ text: node.textContent, splits: node.querySelectorAll('.sw').length, duration: getComputedStyle(node.querySelector('.sw > span')).transitionDuration }));
    assert.ok(before.splits > 0); assert.equal(before.duration, '1s');
    assert.deepEqual(await page.locator('#desktop').evaluate(node => ({ visibility: getComputedStyle(node).contentVisibility, containment: getComputedStyle(node).contain })), { visibility: 'visible', containment: 'none' });
    await page.evaluate(() => NP.scrollTo(0, true));
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#desktop').evaluate(node => getComputedStyle(node).contentVisibility), 'visible');
    await page.evaluate(() => { const node = document.querySelector('#desktop'); NP.scrollTo(node.getBoundingClientRect().top + scrollY - 100, true); });
    await page.waitForTimeout(150);
    assert.deepEqual(await page.locator('#desktop .h2').evaluate(node => ({ text: node.textContent, splits: node.querySelectorAll('.sw').length, duration: getComputedStyle(node.querySelector('.sw > span')).transitionDuration })), before);
    await page.evaluate(() => NP.preparePreviews());
    for (const style of ['material', 'clean']) {
      await page.locator('#themes [data-app-style="' + style + '"]').click();
      assert.equal(await page.locator('html').getAttribute('data-app-style'), style);
    }
  });
});

test('deep links prepare their target before alignment in both languages', async () => {
  for (const path of ['/#desktop', '/en/#desktop']) await visit(async page => {
    await page.evaluate(() => NP.preparePreviews());
    await page.evaluate(() => document.fonts.ready);
    await aligned(page, 'desktop');
    assert.equal(await page.locator('#desktop').evaluate(node => getComputedStyle(node).contain), 'none');
  }, { path });
});

test('FAQ height changes persist content-box sizes and refresh seeds them before deferred startup', async () => {
  await visit(async page => {
    await aligned(page, 'faq');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('np-section-layout') || '{}').heights?.faq > 0);
    const initial = await page.evaluate(() => JSON.parse(localStorage.getItem('np-section-layout')).heights.faq);
    await page.locator('#faq summary').first().click();
    await page.waitForFunction(initial => JSON.parse(localStorage.getItem('np-section-layout')).heights.faq > initial + 10, initial);
    const enlarged = await page.evaluate(() => JSON.parse(localStorage.getItem('np-section-layout')).heights.faq);
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(/\/section-rendering(?:\.min)?\.js(?:\?.*)?$/, async route => { await pending; await route.continue().catch(() => {}); });
    try {
      await page.reload({ waitUntil: 'commit' });
      await page.waitForFunction(height => window.NP?.sectionSeed?.heights.faq >= height, enlarged);
      assert.ok(await page.locator('#np-section-cache').count());
    } finally { release(); }
    await page.waitForFunction(() => NP.contentReady);
    await aligned(page, 'faq');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => !document.querySelector('#np-section-cache') && NP.sectionSeed === null);
    assert.equal(await page.locator('#faq').evaluate(node => getComputedStyle(node).contentVisibility), 'visible');
    await page.waitForFunction(() => { const cache = JSON.parse(localStorage.getItem('np-section-layout') || '{}'); return cache.width === innerWidth && cache.height === innerHeight && cache.heights?.faq > 0; });
  }, { path: '/#faq' });
});

test('bad storage, no IntersectionObserver and unsupported intrinsic sizes all keep normal content available', async () => {
  for (const mode of ['bad-cache', 'no-observer', 'no-intrinsic']) await visit(async page => {
    if (mode === 'bad-cache') {
      assert.equal(await page.locator('#np-section-cache').count(), 0);
      assert.equal(await page.evaluate(() => NP.sectionSeed === undefined), true);
    } else {
      assert.equal(await page.evaluate(() => NP.sections.enabled), false);
      assert.ok(await page.locator('.station[data-render-size]').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).contentVisibility === 'visible')));
    }
  }, { setup: page => page.addInitScript(mode => {
    if (mode === 'bad-cache') localStorage.setItem('np-section-layout', '{bad');
    if (mode === 'no-observer') delete window.IntersectionObserver;
    if (mode === 'no-intrinsic') {
      const supports = CSS.supports;
      CSS.supports = function (property, value) { return property === 'contain-intrinsic-size' ? false : supports.call(this, property, value); };
    }
  }, mode) });
});

test('old and missing markers stay eager while print and reduced motion retain their native behavior', async () => {
  for (const marker of [null, 'sl-old']) await visit(async page => {
    assert.ok(await page.locator('.station[data-render-size]').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).contentVisibility === 'visible')));
  }, { setup: page => page.route(origin + '/', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/\sdata-section-rendering="[^"]*"/, marker ? ' data-section-rendering="' + marker + '"' : '');
    await route.fulfill({ response, body });
  }) });
  await visit(async page => {
    await page.emulateMedia({ media: 'print' });
    await page.waitForFunction(() => [...document.querySelectorAll('.station[data-render-size]')].every(node => node.hasAttribute('data-render-ready')));
    assert.ok(await page.locator('.station[data-render-size]').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).contentVisibility === 'visible')));
    await page.emulateMedia({ media: 'screen' });
    assert.ok(await page.locator('.station[data-render-size]').evaluateAll(nodes => nodes.every(node => node.hasAttribute('data-render-ready'))));
  });
  await visit(async page => {
    await aligned(page, 'desktop');
    assert.equal(await page.locator('#desktop .h2').evaluate(node => getComputedStyle(node).opacity), '1');
  }, { path: '/#desktop', reducedMotion: 'reduce' });
});
