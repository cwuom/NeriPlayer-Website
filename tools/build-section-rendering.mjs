#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySectionLayout, sectionLayoutRoot } from './section-layout.mjs';

export function applySectionRendering(html, language) {
  const seed = readFileSync(new URL('../assets/js/section-seed.js', import.meta.url), 'utf8').trim();
  if (/<\/script/i.test(seed)) throw new Error('Section seed cannot contain a closing script tag');
  const script = '<script id="section-seed">\n' + seed + '\n</script>\n';
  let output = applySectionLayout(html, language);
  if (/<script\b[^>]*\bid="section-seed"/.test(output)) {
    output = output.replace(/<script\b[^>]*\bid="section-seed"[^>]*>[\s\S]*?<\/script>\s*/, script);
  } else {
    if (!output.includes('<style id="critical-css">')) throw new Error('Critical CSS entry not found');
    output = output.replace('<style id="critical-css">', script + '<style id="critical-css">');
  }
  return output;
}

function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--check')) throw new Error('Usage: node tools/build-section-rendering.mjs [--check]');
  for (const [path, language] of [['index.html', 'zh'], ['en/index.html', 'en']]) {
    const file = resolve(sectionLayoutRoot, path);
    const html = readFileSync(file, 'utf8');
    const output = applySectionRendering(html, language);
    if (args.includes('--check')) {
      if (output !== html) throw new Error(path + ': section rendering metadata is stale');
    } else if (output !== html) writeFileSync(file, output);
    console.log(path + ': section rendering' + (args.includes('--check') ? ' (current)' : ''));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
