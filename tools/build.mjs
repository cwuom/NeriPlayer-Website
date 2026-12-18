#!/usr/bin/env node
// 由 src/ 里的一份双语模板生成 index.html 与 en/index.html，版本号和下载地址取自 assets/data/github.json
// 用法：node tools/build.mjs [--watch]
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const asset = path => `${path}?v=${createHash('sha256').update(read(path)).digest('hex').slice(0, 8)}`;

async function build() {
  // 加时间戳是为了在 --watch 时绕开模块缓存
  const { render } = await import(new URL(`src/page.mjs?${Date.now()}`, root));
  const data = JSON.parse(read('assets/data/github.json'));
  mkdirSync(new URL('en/', root), { recursive: true });
  for (const [lang, out] of [['zh', 'index.html'], ['en', 'en/index.html']]) {
    const html = render({ lang, data, asset });
    writeFileSync(new URL(out, root), html);
    console.log(`${out}  ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
  }
}

await build();
if (process.argv.includes('--watch')) {
  let timer;
  watch(fileURLToPath(new URL('src', root)), () => {
    clearTimeout(timer);
    timer = setTimeout(() => build().catch(e => console.error(e.message)), 80);
  });
}
