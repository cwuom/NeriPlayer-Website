#!/usr/bin/env node
// 截取桌面端界面，数据是演示歌曲
// 准备：另外准备一份发布版的 NeriPlayer-Desktop（不要用正在开发的目录），装好依赖和 vendor 子模块，然后
//   python3 tools/capture/desktop-demo.py <那份副本>
// 用法：CHROME=<chrome-headless-shell> node tools/capture/desktop.mjs <那份副本> <输出目录> [只截这几张，逗号隔开]
// 需要 playwright-core，可以用 PLAYWRIGHT_FROM 指向已经装好它的 node_modules
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const req = createRequire(process.env.PLAYWRIGHT_FROM ? join(process.env.PLAYWRIGHT_FROM, 'noop.js') : import.meta.url);
const { chromium } = req('playwright-core');
const app = resolve(process.argv[2]);
const out = join(resolve(process.argv[3]), 'desk');
const only = process.argv[4]?.split(',');
const covers = fileURLToPath(new URL('../../assets/img/covers/', import.meta.url));
const PORT = 1477;
mkdirSync(out, { recursive: true });

const vite = spawn(process.execPath, [join(app, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1'], { cwd: app, env: { ...process.env, NERI_DEV_PORT: String(PORT) }, stdio: ['ignore', 'ignore', 'inherit'] });
process.on('exit', () => vite.kill());
for (let i = 0; i < 80; i++) {
  if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break;
  await new Promise(r => setTimeout(r, 250));
}

const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--use-angle=metal', '--enable-gpu'] });

async function open(lang, theme) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: theme });
  const page = await context.newPage();
  page.on('pageerror', e => console.log(lang, theme, e.message.slice(0, 200)));
  await page.route('https://covers.neri.invalid/*', r => r.fulfill({ contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(covers + r.request().url().split('/').pop()) }));
  await page.addInitScript(([l, t]) => {
    localStorage.setItem('locale', l === 'en' ? 'en' : 'zh-CN');
    localStorage.setItem('theme-mode', t);
    localStorage.setItem('preview:netease-login', '1');
    const D = Date;
    const ahead = new D(2026, 11, 24, 20, 12, 0).getTime() - D.now();
    globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + ahead); } static now() { return D.now() + ahead; } };
  }, [lang, theme]);
  await page.goto(`http://127.0.0.1:${PORT}/?lang=${lang}`, { waitUntil: 'load' });
  await page.waitForSelector('main.content', { timeout: 60000 });
  await page.waitForTimeout(1500);
  const push = async (to, ms = 1500) => { await page.evaluate(r => { document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(r); }, to); await page.waitForTimeout(ms); };
  const want = name => !only || only.includes(name);
  const shot = async name => { await page.mouse.move(700, 3); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}-${theme}-${lang}.png` }); };
  await page.evaluate(async () => {
    const player = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('player');
    const songs = await window.__TAURI_INTERNALS__.invoke('get_playlist_tracks', {});
    const queue = songs.map(x => ({ id: x.id, title: x.title, artist: x.artist, album: x.album, durationMs: x.duration_ms, coverUrl: x.cover_url, audioUrl: `/Users/neri/Music/${x.id}.flac`, source: 'local' }));
    await player.playAll(queue, queue[0].id);
  });
  await page.waitForTimeout(500);
  return { page, push, shot, want, close: () => context.close() };
}

async function run(lang, theme) {
  const { page, push, shot, want, close } = await open(lang, theme);
  // 演示曲放到 0:30.6，和其他截图停在同一刻
  const hold = async () => { await page.evaluate(() => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('player').seekTo(30200); }); await page.waitForTimeout(250); };
  for (const [name, to] of [
    ['home', '/'], ['playlist', '/playlist/local/1'], ['server', '/library?tab=my_music'],
    ['shortcuts', '/settings?section=shortcuts'], ['dlyrics', '/settings?section=desktop_lyrics'],
  ]) if (want(name)) {
    await push(to, 2000);
    if (name === 'server') { await page.locator('main.content').getByText(lang === 'en' ? 'Music servers' : '音乐服务器', { exact: true }).first().click(); await page.waitForTimeout(1500); }
    await hold();
    await shot(name);
  }
  if (want('karaoke') || (theme === 'light' && want('npplate'))) {
    await push('/', 600);
    await page.keyboard.press('Meta+KeyP');
    await page.waitForSelector('.now-playing');
    await page.waitForTimeout(2500);
  }
  if (want('karaoke')) {
    // 先让假后端「下载」完模型，装好后会自己打开
    await page.getByRole('button', { name: lang === 'en' ? 'Karaoke' : '卡拉 OK', exact: true }).first().click();
    await page.waitForTimeout(500);
    await page.locator('.karaoke-panel').getByRole('button', { name: /MB/ }).click();
    await page.waitForTimeout(6000);
    await hold();
    await page.mouse.move(30, 790);
    await page.waitForTimeout(800);
    await hold();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/karaoke-${theme}-${lang}.png` });
  }
  if (theme === 'light' && want('npplate')) {
    // 首屏那张底图：歌词、进度和播放键由网页自己画，这里先藏起来
    if (want('karaoke')) { await page.getByRole('button', { name: lang === 'en' ? 'Karaoke' : '卡拉 OK', exact: true }).first().click(); await page.waitForTimeout(500); }
    await page.addStyleTag({ content: '.lyrics-view,.waveform-container,.np-time,.play-icon-inner{visibility:hidden!important}' });
    await page.mouse.move(30, 790);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/npplate-${theme}-${lang}.png` });
  }
  await close();
}

const jobs = [['zh', 'light'], ['zh', 'dark'], ['en', 'light'], ['en', 'dark']];
await Promise.all(jobs.map(job => run(...job)));
await browser.close();
vite.kill();
