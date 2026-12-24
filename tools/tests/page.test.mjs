import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { SONG, SONG_LENGTH, IDLE_AT } from '../../src/song.mjs';
import { render } from '../../src/page.mjs';

const root = new URL('../../', import.meta.url);
const data = JSON.parse(readFileSync(new URL('assets/data/github.json', root)));
const used = new Set();
const pages = Object.fromEntries(['zh', 'en'].map(lang => [lang, render({ lang, data, asset: path => { used.add(path); return path; } })]));

test('页面引用的每个本地文件都存在', () => {
  for (const path of used) assert.ok(existsSync(new URL(path, root)), path);
});

test('两种语言的结构一致，站内链接和标签都能找到目标', () => {
  const ids = html => [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids(pages.zh), ids(pages.en));
  for (const html of Object.values(pages)) {
    const all = ids(html);
    assert.equal(new Set(all).size, all.length, 'id 不能重复');
    for (const [, id] of html.matchAll(/(?:href="#|aria-controls="|aria-labelledby=")([^"]+)"/g)) assert.ok(all.includes(id), id);
  }
});

test('下载按钮都指向当前版本的安装包', () => {
  for (const html of Object.values(pages)) for (const key of ['android', 'desktop']) {
    const { assets } = data[key].latest;
    for (const { browser_download_url: url } of assets) if (!/\.msi$/.test(url)) assert.ok(html.includes(url), url);
  }
});

test('每个系统都有一键下载，直接指向安装包', () => {
  const want = { android: [/arm64-v8a\.apk$/], win: [/x64-setup\.exe$/], mac: [/aarch64.*\.dmg$/, /x64.*\.dmg$/], linux: [/AppImage/] };
  for (const html of Object.values(pages)) for (const [os, files] of Object.entries(want)) {
    const hero = [...html.matchAll(new RegExp(`data-for="${os}"[^>]* href="([^"]*)"`, 'g'))].map(m => m[1]);
    const block = html.split(`data-sys="${os}"`)[1].split('class="get__txt"')[0];
    const big = [...block.matchAll(/class="get__btn"[^>]* href="([^"]*)"/g)].map(m => m[1]);
    assert.deepEqual(big, hero, os);
    assert.equal(hero.length, files.length, os);
    files.forEach((re, i) => assert.match(hero[i], re));
  }
});

test('iOS 有自己的按钮：正式版附带安装包时直接下载，没有时带去安装说明', () => {
  const ipa = { name: 'NeriPlayer-x-iOS-preview.ipa', browser_download_url: 'https://github.com/cwuom/NeriPlayer/releases/download/x/NeriPlayer-x-iOS-preview.ipa', size: 9e6, digest: null };
  const next = structuredClone(data);
  next.android.latest.assets = [...next.android.latest.assets.filter(x => !/ipa$/.test(x.name)), ipa];
  const bare = structuredClone(next);
  bare.android.latest.assets.pop();
  const button = d => render({ lang: 'zh', data: d, asset: x => x }).match(/data-for="ios"[^>]* href="([^"]*)"/)[1];
  assert.equal(button(next), ipa.browser_download_url);
  assert.match(button(bare), /#iphone-和-ipad预览版$/);
});

test('尝鲜版的标记在下一个正式版发布后自己消失', () => {
  const at = published_at => { const d = structuredClone(data); d.android.latest.published_at = published_at; return render({ lang: 'zh', data: d, asset: x => x }); };
  assert.ok(at('2026-12-22T00:00:00Z').includes('tag--soon'));
  assert.ok(!at('2027-01-01T00:00:00Z').includes('tag--soon'));
});

test('逐字时间按顺序排列，没有超出歌曲长度', () => {
  let last = 0;
  for (const [from, to, words, starts] of SONG) {
    assert.equal(words.length, starts.length + 1, words.join(''));
    for (const t of [from, ...starts, to]) { assert.ok(t >= last, words.join('')); last = t; }
  }
  assert.ok(last < SONG_LENGTH && SONG.some(l => IDLE_AT >= l[0] && IDLE_AT < l[1]));
});

test('脚本加上的状态名不和带样式的段落重名', () => {
  const read = path => readFileSync(new URL(path, root), 'utf8');
  const js = ['main.js', 'dsp.mjs'].map(f => read(`assets/js/${f}`)).join('\n');
  const states = new Set([...js.matchAll(/classList\.(?:add|toggle)\('([\w-]+)'/g)].map(m => m[1]));
  const css = read('assets/css/main.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const bare = new Set([...css.matchAll(/([^{}]+)\{/g)].flatMap(m => m[1].split(',')).map(s => s.trim().match(/^\.([\w-]+)$/)?.[1]).filter(Boolean));
  const fixed = new Set([...pages.zh.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
  assert.ok(states.has('is-singing'));
  assert.deepEqual([...states].filter(s => bare.has(s) && fixed.has(s)), []);
});

test('滑过头露出的底色接得上首尾，点按时没有系统的方块高亮', () => {
  const html = readFileSync(new URL('assets/css/main.css', root), 'utf8').match(/^html \{([^}]*)\}/m)[1];
  assert.match(html, /background: var\(--night\)/);
  assert.match(html, /-webkit-tap-highlight-color: transparent/);
});
