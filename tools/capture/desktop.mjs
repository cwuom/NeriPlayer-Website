#!/usr/bin/env node
// 截取桌面端界面。数据是演示用的假数据，见 site-mock.ts
// 准备：另外克隆一份 NeriPlayer-Desktop（不要在正在开发的目录里改），然后在那份里
//   git apply <本目录>/desktop.patch
//   cp <本目录>/site-mock.ts src/__site_mock.ts
//   cp -r <本仓库>/assets/img/covers public/__covers
//   npm i && NERI_DEV_PORT=1477 npx vite
// 用法：CHROME=<Chrome 可执行文件> node tools/capture/desktop.mjs <输出目录>
// 需要 playwright-core，可以用 PLAYWRIGHT_FROM 指向已经装好它的 node_modules
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const req = createRequire(process.env.PLAYWRIGHT_FROM ? join(process.env.PLAYWRIGHT_FROM, 'noop.js') : import.meta.url);
const { chromium } = req('playwright-core');
const chrome = process.env.CHROME;
const out = join(process.argv[2], 'desk');
mkdirSync(out, { recursive: true });

const b=await chromium.launch({executablePath:chrome,headless:true,args:['--hide-scrollbars','--force-color-profile=srgb']});
async function run(lang,theme){
  const ctx=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:theme}); const p=await ctx.newPage(); const tag=`${theme}-${lang}`;
  await p.route('https://covers.neri.invalid/__covers/*',r=>r.fulfill({contentType:'image/jpeg',body:readFileSync(new URL('../../assets/img/covers/'+r.request().url().split('/').pop(),import.meta.url))}));
  await p.addInitScript(([l,t])=>{localStorage.setItem('locale',l==='en'?'en':'zh-CN');localStorage.setItem('theme-mode',t);const D=Date;const base=new D(2026,11,18,20,12,0).getTime()-D.now();globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+base)}static now(){return D.now()+base}}},[lang,theme]);
  await p.goto(`http://localhost:1477/?lang=${lang}`,{waitUntil:'networkidle'}); await p.waitForSelector('main.content'); await p.waitForTimeout(800);
  const app=(f,...a)=>p.evaluate(f,...a);
  const push=async(r,sel='main.content')=>{await app(r=>document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(r),r);await p.waitForSelector(sel);await p.waitForTimeout(1300)};
  const shot=async n=>{await p.mouse.move(700,3);await p.waitForTimeout(250);await p.screenshot({path:`${out}/${n}-${tag}.png`})};
  await app(async()=>{const pl=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('player');const q=window.__SITE_QUEUE;pl.playAll(q,q[0].id);await new Promise(r=>setTimeout(r,600));await pl.play(q[0],'local',30600);pl.updateAudioEffectsProfile?.({enabled:true});pl.setAudioEffectsPreset?.('rock')});
  await push('/');await shot('home'); await push('/explore');await shot('explore'); await push('/playlist/local/1');await shot('playlist');
  await push('/stats');await p.waitForTimeout(800);await shot('stats');
  await app(()=>{const m=[...document.querySelectorAll('main.content *')].find(e=>/mood/i.test(String(e.className))&&e.getBoundingClientRect().height>120);m&&m.scrollIntoView({block:'center'})});await p.waitForTimeout(500);await shot('mood');
  await push('/settings?section=audio_effects');await shot('effects');
  await push('/settings?section=shortcuts');await shot('shortcuts'); await push('/settings?section=desktop_lyrics');await shot('dlyrics');
  await push('/'); await app(()=>{const e=[...document.querySelectorAll('footer .material-symbols-rounded, .mini-player .material-symbols-rounded, .player-bar .material-symbols-rounded')].find(e=>/group/.test(e.textContent));e&&e.closest('button').click()});await p.waitForTimeout(900);await shot('together');await p.keyboard.press('Escape');
  if(theme==='light'){await push('/');await p.keyboard.press('Meta+KeyP');await p.waitForSelector('.now-playing');await p.waitForTimeout(2600);await p.mouse.move(30,790);await p.waitForTimeout(400);
    await p.addStyleTag({content:'.lyrics-view,.waveform-container,.np-time,.play-icon-inner{visibility:hidden!important}'});await p.waitForTimeout(300);await p.screenshot({path:`${out}/npplate-${tag}.png`})}
  await ctx.close();
}
await Promise.all([run('zh','light'),run('zh','dark')]); await Promise.all([run('en','light'),run('en','dark')]); await b.close();
