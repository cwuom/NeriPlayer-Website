#!/usr/bin/env node
// 重新生成分享图 assets/img/og-image.jpg：先运行 node tools/serve.mjs 6060，再
//   CHROME=<Chrome 可执行文件> node tools/make-images.mjs [站点地址]
// 需要 playwright-core，可以用 PLAYWRIGHT_FROM 指向已经装好它的 node_modules
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const req = createRequire(process.env.PLAYWRIGHT_FROM ? join(process.env.PLAYWRIGHT_FROM, 'noop.js') : import.meta.url);
const { chromium } = req('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' });
await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  // 分享图只留名字、标题和窗口，字放大到缩略图里也能看清
  style.textContent = `.nav__links, .nav__btn, .nav__get, .hero__copy, .stage .phone { display: none !important; }
    .nav__in { height: 104px; } .nav__brand { font-size: 27px; } .nav__brand img { width: 50px; height: 50px; border-radius: 14px; }
    .hero__top { display: block; padding-top: 120px; } h1 { font-size: 86px; white-space: nowrap; } h1 span { display: inline; }
    .stage, .stage > .pin { position: relative; height: auto; padding: 0; } .stage__in { width: 1080px; padding-top: 40px; } .stage__win { width: 100%; } .stage *, .sky { animation: none !important; }`;
  document.head.append(style);
}));
await page.goto(process.argv[2] || 'http://localhost:6060/', { waitUntil: 'load' });
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.querySelectorAll('.stage img')].map(i => i.decode())]));
await page.screenshot({ path: fileURLToPath(new URL('../assets/img/og-image.jpg', import.meta.url)), type: 'jpeg', quality: 88 });
await browser.close();
