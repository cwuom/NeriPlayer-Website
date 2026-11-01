#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySectionLayout, buildSectionLayoutCss, estimateSectionHeight, readSectionLayout, sectionGeometrySource, sectionLayoutRoot, sectionModelVersion } from './section-layout.mjs';

export const measuredWidths = [320, 340, 350, 370, 371, 390, 420, 421, 430, 431, 479, 480, 560, 561, 600, 601, 680, 681, 700, 701, 726, 727, 760, 761, 900, 901, 973, 974, 980, 981, 1000, 1040, 1080, 1081, 1180, 1181, 1200, 1201, 1209, 1210, 1280, 1440, 1920];
export const validationWidths = [360, 800, 1024];
const height = 844;
const modelPath = join(sectionLayoutRoot, 'tools/data/section-layout.json');
const cssPath = join(sectionLayoutRoot, 'assets/css/section-layout.css');

export function assessSectionEstimates(model) {
  const errors = [];
  for (const language of ['zh', 'en']) for (const width of validationWidths) {
    const sample = model.languages[language].validation[width];
    let delta = 0;
    const sections = model.sections.map(id => {
      const actual = sample.heights[id], estimate = estimateSectionHeight(model, language, id, width);
      delta += estimate - actual;
      return { id, actual, estimate, relativeError: Math.abs(estimate - actual) / actual };
    });
    errors.push({ language, width, documentHeight: sample.documentHeight, estimatedDocumentHeight: sample.documentHeight + delta, pageRelativeError: Math.abs(delta) / sample.documentHeight, sections });
  }
  return { widths: validationWidths, maxSectionRelativeError: Math.max(...errors.flatMap(sample => sample.sections.map(section => section.relativeError))), maxPageRelativeError: Math.max(...errors.map(sample => sample.pageRelativeError)), samples: errors };
}

async function serve(directory) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
  const server = createServer(async (request, response) => {
    try {
      let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const target = join(directory, path);
      if (relative(directory, target).startsWith('..')) throw new Error('Invalid path');
      const bytes = await readFile(target);
      response.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(bytes);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { origin: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
}

async function measure(revision) {
  const directory = await mkdtemp(join(tmpdir(), 'neriplayer-section-layout-'));
  let browser, server;
  try {
    const resolvedRevision = execFileSync('git', ['rev-parse', revision + '^{commit}'], { cwd: sectionLayoutRoot, encoding: 'utf8' }).trim();
    const archive = execFileSync('git', ['archive', resolvedRevision], { cwd: sectionLayoutRoot, maxBuffer: 100 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', directory], { input: archive });
    for (const path of ['index.html', 'en/index.html']) {
      const file = join(directory, path);
      const html = (await readFile(file, 'utf8')).replace(/\sdata-section-rendering="[^"]*"/g, '')
        .replace(/<script\b[^>]*\bid="section-seed"[^>]*>[\s\S]*?<\/script>\s*/g, '')
        .replace(/<script\b[^>]*\bsrc="[^" ]*\/section-rendering(?:\.min)?\.js[^" ]*"[^>]*><\/script>/g, '');
      await writeFile(file, html);
    }
    server = await serve(directory);
    const require = createRequire(process.env.PLAYWRIGHT_FROM ? join(resolve(process.env.PLAYWRIGHT_FROM), 'noop.js') : import.meta.url);
    const { chromium } = require('playwright');
    browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', headless: true });
    const model = { schema: 1, viewportHeight: height, widths: measuredWidths, sections: [], source: { revision: resolvedRevision, ...sectionGeometrySource(directory) }, measurement: { browser: browser.version(), platform: process.platform, preparation: 'original preview initialization, real section scrolling and loaded fonts before resizing' }, languages: {} };
    const errors = [];
    for (const language of ['zh', 'en']) {
      const page = await browser.newPage({ viewport: { width: 390, height }, reducedMotion: 'no-preference' });
      page.on('pageerror', error => errors.push(language + ': ' + error.message));
      page.on('response', response => { if (response.status() >= 400) errors.push(language + ': HTTP ' + response.status() + ' ' + response.url()); });
      await page.goto(server.origin + (language === 'zh' ? '/' : '/en/'), { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.NP?.baseReady && NP.contentReady);
      await page.evaluate(() => NP.preparePreviews());
      const ids = await page.locator('.station:not(#download):not(#play)').evaluateAll(elements => elements.map(element => element.id));
      if (!model.sections.length) model.sections = ids;
      else if (ids.join(',') !== model.sections.join(',')) throw new Error('Language section ids differ');
      for (const id of ids) {
        await page.evaluate(id => { const element = document.getElementById(id); scrollTo(0, element.getBoundingClientRect().top + scrollY - 100); }, id);
        await page.waitForFunction(id => document.getElementById(id).hasAttribute('data-fonts-ready'), id);
      }
      await page.waitForFunction(() => document.fonts.status === 'loaded');
      await page.waitForTimeout(1600);
      model.languages[language] = { samples: {}, validation: {} };
      for (const width of [...new Set(measuredWidths.concat(validationWidths))].sort((a, b) => a - b)) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(() => document.fonts.status === 'loaded');
        await page.waitForTimeout(650);
        const sample = await page.evaluate(() => ({ documentHeight: document.documentElement.scrollHeight, heights: Object.fromEntries([...document.querySelectorAll('.station:not(#download):not(#play)')].map(element => {
          const style = getComputedStyle(element);
          return [element.id, element.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth)];
        })) }));
        model.languages[language][measuredWidths.includes(width) ? 'samples' : 'validation'][width] = sample;
        console.log(language + ' ' + width + 'px: measured ' + ids.length + ' sections');
      }
      await page.close();
    }
    if (errors.length) throw new Error(errors.join('\n'));
    model.validation = assessSectionEstimates(model);
    model.version = sectionModelVersion(model);
    return model;
  } finally { await browser?.close(); await server?.close(); await rm(directory, { recursive: true, force: true }); }
}

async function main() {
  const args = process.argv.slice(2);
  const shouldMeasure = args.includes('--measure'), shouldCheck = args.includes('--check');
  let revision = 'HEAD';
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--revision' && args[index + 1]) revision = args[++index];
    else if (!['--measure', '--check'].includes(args[index])) throw new Error('Usage: node tools/build-section-layout.mjs [--check | --measure [--revision COMMIT]]');
  }
  if (shouldMeasure && shouldCheck) throw new Error('Choose either --measure or --check');
  const model = shouldMeasure ? await measure(revision) : readSectionLayout();
  const css = buildSectionLayoutCss(model);
  if (shouldMeasure) {
    await mkdir(join(sectionLayoutRoot, 'tools/data'), { recursive: true });
    await writeFile(modelPath, JSON.stringify(model, null, 2) + '\n');
    await writeFile(cssPath, css);
  } else {
    const source = sectionGeometrySource();
    if (source.signature !== model.source.signature) throw new Error('Section geometry inputs changed; remeasure the model');
    if (shouldCheck && await readFile(cssPath, 'utf8') !== css) throw new Error('section-layout.css is stale; run node tools/build-section-layout.mjs');
    if (!shouldCheck) await writeFile(cssPath, css);
    for (const [language, path] of [['zh', 'index.html'], ['en', 'en/index.html']]) {
      const html = await readFile(join(sectionLayoutRoot, path), 'utf8');
      const output = applySectionLayout(html, language, model);
      if (applySectionLayout(output, language, model) !== output) throw new Error('Section layout application is not idempotent');
    }
  }
  console.log(JSON.stringify({ version: model.version, maxSectionErrorPercent: model.validation.maxSectionRelativeError * 100, maxPageErrorPercent: model.validation.maxPageRelativeError * 100, measured: shouldMeasure, checked: shouldCheck }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
