import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applySectionLayout, buildSectionLayoutCss, estimateSectionHeight, normalizeSectionBody, readSectionLayout, sectionGeometrySource, sectionModelVersion, validateSectionLayout } from '../section-layout.mjs';

const root = new URL('../../', import.meta.url);
const model = readSectionLayout();
const page = language => readFileSync(new URL(language === 'en' ? 'en/index.html' : 'index.html', root), 'utf8');

test('the measured model and generated stylesheet identify the current geometry sources', () => {
  assert.equal(model.schema, 1);
  assert.equal(model.viewportHeight, 844);
  assert.equal(model.sections.length, 14);
  assert.equal(model.version, sectionModelVersion(model));
  assert.equal(model.source.signature, sectionGeometrySource().signature);
  assert.equal(readFileSync(new URL('assets/css/section-layout.css', root), 'utf8'), buildSectionLayoutCss(model));
});

test('the check command needs neither a browser executable nor browser dependencies', () => {
  const output = execFileSync(process.execPath, ['tools/build-section-layout.mjs', '--check'], { cwd: new URL('../../', import.meta.url), env: { ...process.env, CHROME: '/missing-browser', PLAYWRIGHT_FROM: '/missing-browser-dependencies' }, encoding: 'utf8' });
  assert.equal(JSON.parse(output).checked, true);
});

for (const language of ['zh', 'en']) test(language + ' inline placeholders are repeatable and leave playback, download and content intact', () => {
  const source = page(language);
  const output = applySectionLayout(source, language, model);
  assert.equal(applySectionLayout(output, language, model), output);
  assert.match(output, new RegExp('data-section-rendering="' + model.version + '"'));
  assert.ok(output.match(/<html\b[^>]*>/)[0].includes('data-section-widths="' + model.widths.join(',') + '"'));
  assert.equal((output.match(/\sdata-section-widths=/g) || []).length, 1);
  assert.equal((output.match(/\sdata-render-size=/g) || []).length, 14);
  assert.equal(normalizeSectionBody(output), normalizeSectionBody(source));
  for (const id of ['download', 'play']) {
    const pattern = new RegExp('<section\\b[^>]*\\bid="' + id + '"[^>]*>');
    assert.equal(pattern.exec(output)?.[0], pattern.exec(source)?.[0]);
  }
  assert.ok(output.includes('--sh0:clamp('));
  assert.match(output, new RegExp('--sh' + (model.widths.length - 2) + ':(?:clamp\\(|[\\d.]+px)'));
  assert.equal(output.includes('3 * (clamp(380px'), false, 'playback stays outside the placeholder model');
  const style = '<section class="station" id="themes" style="color:red;--other:2;--sh0:0px"';
  const altered = source.replace(/<section class="station" id="themes"/, style);
  const reapplied = applySectionLayout(altered, language, model);
  assert.match(reapplied, /id="themes"[^>]*style="color:red;--other:2;--sh0:(?:clamp\(|[\d.]+px)/);
  assert.equal(applySectionLayout(reapplied, language, model), reapplied);
});

test('Chinese and English share media selection but retain their distinct measurements', () => {
  assert.notEqual(applySectionLayout(page('zh'), 'zh', model).match(/--sh0:[^;]+/)?.[0], applySectionLayout(page('en'), 'en', model).match(/--sh0:[^;]+/)?.[0]);
  const css = buildSectionLayoutCss(model);
  assert.match(css, /--sh:var\(--sh0\);--section-visibility:auto/);
  assert.equal((css.match(/--section-visibility:auto/g) || []).length, 1);
  assert.equal((css.match(/@media\(min-width:/g) || []).length, model.widths.length - 2);
  assert.doesNotMatch(css, /content-visibility:|contain-intrinsic-size:|url\(/);
  assert.ok(css.includes('html[data-section-rendering="' + model.version + '"] .station[data-render-size]'));
});

test('piecewise interpolation exactly recovers measured endpoints and clamps outside the measured range', () => {
  for (const language of ['zh', 'en']) for (const id of model.sections) {
    for (const width of model.widths) assert.equal(estimateSectionHeight(model, language, id, width), model.languages[language].samples[width].heights[id]);
    assert.equal(estimateSectionHeight(model, language, id, 200), model.languages[language].samples[model.widths[0]].heights[id]);
    assert.equal(estimateSectionHeight(model, language, id, 4000), model.languages[language].samples[model.widths.at(-1)].heights[id]);
  }
});

test('constant measurement intervals use a single pixel value without redundant CSS arithmetic', () => {
  const constant = structuredClone(model);
  for (const language of ['zh', 'en']) for (const width of constant.widths) constant.languages[language].samples[width].heights.themes = 1234.5;
  constant.version = sectionModelVersion(constant);
  for (const language of ['zh', 'en']) {
    const html = applySectionLayout(page(language), language, constant);
    const tag = html.match(/<section\b[^>]*\bid="themes"[^>]*>/)[0];
    const values = [...tag.matchAll(/--sh\d+:([^;"']+)/g)].map(match => match[1]);
    assert.equal(values.length, constant.widths.length - 1);
    assert.ok(values.every(value => value === '1234.5px'));
    assert.doesNotMatch(tag, /clamp\(|calc\(|vw/);
  }
});

test('source normalization ignores generated placeholders, head changes and script versions', () => {
  const source = page('zh');
  const output = applySectionLayout(source, 'zh', model).replace('</head>', '<script src="assets/js/section-rendering.js?v=abcdef"></script></head>');
  assert.equal(normalizeSectionBody(output), normalizeSectionBody(source));
  assert.notEqual(normalizeSectionBody(source.replace('每一首歌', '每一段音乐')), normalizeSectionBody(source));
});

test('refreshing an existing model marker preserves the position and quoting of other root attributes', () => {
  for (const quote of ['"', "'"]) {
    const source = page('zh').replace(/<html\b[^>]*>/, '<html lang="zh-CN" data-section-rendering=' + quote + 'sl-old' + quote + ' class="js" data-hero-serif="zh">');
    const output = applySectionLayout(source, 'zh', model);
    assert.equal(output.match(/<html\b[^>]*>/)[0], '<html lang="zh-CN" data-section-rendering=' + quote + model.version + quote + ' class="js" data-hero-serif="zh" data-section-widths="' + model.widths.join(',') + '">');
    assert.equal(applySectionLayout(output, 'zh', model), output);
  }
});

test('existing root width metadata updates in place without changing other attributes or quotes', () => {
  for (const quote of ['"', "'"]) {
    const source = page('zh').replace(/<html\b[^>]*>/, '<html lang="zh-CN" data-section-widths=' + quote + '320,390' + quote + ' class="js" data-section-rendering="sl-old" data-hero-serif="zh">');
    const output = applySectionLayout(source, 'zh', model);
    assert.equal(output.match(/<html\b[^>]*>/)[0], '<html lang="zh-CN" data-section-widths=' + quote + model.widths.join(',') + quote + ' class="js" data-section-rendering="' + model.version + '" data-hero-serif="zh">');
    assert.equal(applySectionLayout(output, 'zh', model), output);
    assert.equal(normalizeSectionBody(output), normalizeSectionBody(source));
  }
});

test('missing sections, duplicate sections and unsupported languages cannot silently receive bad placeholders', () => {
  const source = page('zh');
  assert.throws(() => applySectionLayout(source.replace('id="themes"', 'id="missing"'), 'zh', model), /Unexpected section layout target/);
  assert.throws(() => applySectionLayout(source.replace('</body>', '<section class="station" id="themes"></section></body>'), 'zh', model), /Unexpected section layout target/);
  assert.throws(() => applySectionLayout(source, 'fr', model), /Unknown section layout language/);
  assert.throws(() => estimateSectionHeight(model, 'zh', 'themes', NaN), /finite/);
});

test('corrupted, nonfinite and inconsistent measurement models are rejected', () => {
  const copy = () => structuredClone(model);
  let bad = copy(); bad.widths[1] = bad.widths[0];
  assert.throws(() => validateSectionLayout(bad), /ascending/);
  bad = copy(); bad.languages.zh.samples[bad.widths[0]].heights.themes = 0;
  assert.throws(() => validateSectionLayout(bad), /Invalid measured height/);
  bad = copy(); bad.source.signature = 'f'.repeat(64);
  assert.throws(() => validateSectionLayout(bad), /Invalid section geometry source signature/);
  bad = copy(); bad.languages.en.samples[bad.widths[0]].heights.themes += 1;
  assert.throws(() => validateSectionLayout(bad), /version/);
});
