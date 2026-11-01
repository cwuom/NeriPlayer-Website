import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildCriticalCss } from '../build-critical-css.mjs';
import { applySectionRendering } from '../build-section-rendering.mjs';
import { readSectionLayout } from '../section-layout.mjs';

const root = new URL('../../', import.meta.url);

for (const [path, language] of [['index.html', 'zh'], ['en/index.html', 'en']]) {
  test(path + ' publishes its own measured layout and the exact inline cache seed', () => {
    const html = readFileSync(new URL(path, root), 'utf8');
    const seed = readFileSync(new URL('assets/js/section-seed.js', root), 'utf8').trim();
    const model = readSectionLayout();
    assert.ok(applySectionRendering(html, language) === html, 'published HTML must be reproducible');
    assert.ok(html.includes('data-section-rendering="' + model.version + '"'));
    assert.ok(html.includes('data-section-widths="' + model.widths.join(',') + '"'));
    assert.equal((html.match(/id="section-seed"/g) || []).length, 1);
    assert.ok(html.includes('<script id="section-seed">\n' + seed + '\n</script>'));
    assert.ok(html.indexOf('id="section-seed"') < html.indexOf('id="critical-css"'), 'restoration sizes must be available before the full stylesheet can render');
    const tags = [...html.matchAll(/<section\b[^>]*>/g)].map(match => match[0]);
    for (const id of ['play', 'download']) {
      const tag = tags.find(tag => tag.includes('id="' + id + '"'));
      assert.ok(tag && !tag.includes('data-render-size'), id + ' must always use immediate layout');
    }
    assert.equal(tags.filter(tag => tag.includes('data-render-size=')).length, model.sections.length);
    for (const id of model.sections) {
      const tag = tags.find(tag => tag.includes('id="' + id + '"'));
      assert.ok(tag?.includes('--sh0:'), id + ' needs a no-request initial size');
    }
  });
}

test('reapplying rendering metadata does not alter public content or translation', () => {
  const zh = readFileSync(new URL('index.html', root), 'utf8');
  const en = readFileSync(new URL('en/index.html', root), 'utf8');
  const text = html => html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  assert.equal(text(applySectionRendering(zh, 'zh')), text(zh));
  assert.equal(text(applySectionRendering(en, 'en')), text(en));
  assert.ok(applySectionRendering(applySectionRendering(zh, 'zh'), 'zh') === zh, 'reapplying metadata must be idempotent');
  assert.notEqual(/id="themes"[^>]*style="([^"]+)"/.exec(zh)?.[1], /id="themes"[^>]*style="([^"]+)"/.exec(en)?.[1], 'English must not inherit Chinese placeholder sizes');
});

test('critical CSS can use head-selected section sizes without loading the full media model', async () => {
  const css = await buildCriticalCss();
  assert.ok(css.includes('content-visibility:var(--section-visibility,visible)'), 'critical CSS must respect the versioned head opt-in');
  assert.ok(css.includes('contain-intrinsic-size:auto var(--section-cache-height,var(--sh))'), 'early rendering must use measured content-box estimates');
  assert.ok(Buffer.byteLength(css) < 27 * 1024, 'early section guards must fit within the existing critical CSS budget');
  assert.ok(!css.includes('--sh0:'), 'the measured formulas remain in HTML and the full stylesheet selects later widths');
});
