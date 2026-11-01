import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test, { after } from 'node:test';
import { readSectionLayout, estimateSectionHeight } from '../section-layout.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.env.SITE_URL || 'http://localhost:6068';
const model = readSectionLayout();
let browser;
after(async () => { await browser?.close(); });

for (const [path, language] of [['/', 'zh'], ['/en/', 'en']]) for (const width of [390, 1440]) {
  test(path + ' ' + width + 'px uses measured offscreen sizes before full CSS, then releases the head override', async () => {
    browser ||= await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', headless: true });
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let release;
    const styles = new Promise(resolve => { release = resolve; });
    await page.route('**/__live', route => route.abort());
    await page.route(url => url.pathname.endsWith('/site.css'), async route => { await styles; await route.continue(); });
    if (width === 390) await page.addInitScript(cache => localStorage.setItem('np-section-layout', JSON.stringify(cache)), {
      version: model.version, lang: language === 'zh' ? 'zh-CN' : 'en', width, height: 844,
      heights: Object.fromEntries(['faq', 'sources'].map(id => [id, estimateSectionHeight(model, language, id, width)])),
    });
    try {
      await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.NP?.sections);
      const before = await page.locator('#faq').evaluate(section => {
        const css = getComputedStyle(section);
        return {
          early: !!document.getElementById('np-section-initial'),
          full: !!document.querySelector('link[data-deferred-style]')?.sheet,
          prepared: section.hasAttribute('data-render-ready'),
          visibility: css.contentVisibility,
          height: section.getBoundingClientRect().height,
        };
      });
      assert.equal(before.early, true);
      assert.equal(before.full, false);
      assert.equal(before.prepared, false);
      assert.equal(before.visibility, 'auto');
      assert.ok(Math.abs(before.height - estimateSectionHeight(model, language, 'faq', width)) < .1, 'critical rendering must use the measured viewport interval, not a generic placeholder');
      const rotatedWidth = width === 390 ? 1440 : 390;
      await page.setViewportSize({ width: rotatedWidth, height: 844 });
      await page.waitForFunction(expected => Math.abs(document.getElementById('sources').getBoundingClientRect().height - expected) < .1,
        estimateSectionHeight(model, language, 'sources', rotatedWidth), { timeout: 3000 });
      assert.equal(await page.locator('#np-section-initial').count(), 1, 'resizing before full CSS must update the same temporary style');
      assert.equal(await page.locator('#np-section-cache').count(), 0, 'old viewport cache must not override the updated interval');
      release();
      await page.waitForFunction(() => NP.contentReady);
      assert.equal(await page.locator('#np-section-initial').count(), 0, 'full responsive CSS must take over permanently');
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.locator('#np-section-initial').count(), 0, 'later resize must not recreate the temporary override');
      assert.equal(await page.locator('#faq').evaluate(section => getComputedStyle(section).contentVisibility), 'auto');
      await page.locator('#faq').scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.getElementById('faq').hasAttribute('data-render-ready'));
      assert.equal(await page.locator('#faq').evaluate(section => getComputedStyle(section).contentVisibility), 'visible');
      assert.deepEqual(errors, []);
    } finally { release(); await page.close(); }
  });
}
