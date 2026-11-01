import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../assets/js/main.js', import.meta.url), 'utf8');

async function fixture() {
  const jobs = [], ready = [], clicks = [], listeners = new Map(), preparations = [], order = [], geometry = [], retargets = [];
  const node = id => ({ id, classList: { contains: name => name === 'station', add() {}, remove() {}, toggle() {} }, getAttribute: () => id === 'top' ? '0' : '1', matches: () => false, querySelector: () => null, closest: selector => selector === '.station,.footer' ? section : null });
  const section = node('sources'), top = node('top'), nav = { offsetHeight: 60, classList: { remove() {} } }, main = {};
  const NP = {
    env: { reduced: true }, math: {}, vp: { h: 844 }, scroll: { y: 0 },
    $: selector => selector === '#nav' ? nav : selector === '#main' ? main : null,
    $$: selector => selector === '[data-station]' ? [top, section] : [],
    absTop(element) { geometry.push(element.id); return element.id === 'top' ? 0 : 2000; },
    sections: { prepare(target) { if (target) { preparations.push(target.id); geometry.push('prepare:' + target.id); } }, init() { order.push('sections'); }, onPrepare(callback) { this.callback = callback; } },
    motion: { initTheme() {}, initHero() {}, init() { order.push('motion'); } },
    smoothScroll: { init() {}, update() {}, isAnimating: () => false },
    addFrame() {}, start() {}, measure() {}, onResize() {}, demos: { init() {} }, github: { init() {} },
    scrollTo(value) { window.scrollY = value; }, retargetScroll(value) { retargets.push(value); window.scrollY = value; },
  };
  const window = { NP, scrollY: 0, addEventListener(type, callback) { listeners.set(type, [...listeners.get(type) || [], callback]); }, IntersectionObserver: class { observe() {} disconnect() {} } };
  const document = {
    readyState: 'loading', currentScript: { src: 'https://site.test/assets/js/main.js' },
    documentElement: { classList: { add() {} }, scrollHeight: 5000 }, fonts: { ready: Promise.resolve(), addEventListener() {} },
    addEventListener(type, callback) { if (type === 'DOMContentLoaded') ready.push(callback); if (type === 'click') clicks.push(callback); },
    getElementById: id => id === 'sources' ? section : id === 'top' ? top : null,
    createElement: () => ({ dataset: {}, remove() {} }), head: { appendChild(link) { jobs.push(() => link.onload()); } },
  };
  vm.runInNewContext(source, { window, document, location: { hash: '' }, history: { replaceState() {} }, IntersectionObserver: window.IntersectionObserver, requestAnimationFrame: callback => jobs.push(callback), setTimeout: callback => jobs.push(callback), clearTimeout() {} });
  const drain = async () => { let count = 0; for (;;) { await setImmediate(); if (!jobs.length) break; assert.ok(count++ < 80, 'startup and anchor correction must settle'); jobs.shift()(); } };
  ready.forEach(callback => callback()); await drain();
  assert.equal(NP.contentReady, true);
  return {
    NP, window, geometry, preparations, order, retargets, drain,
    click() { const anchor = { getAttribute: () => '#sources' }; clicks.forEach(callback => callback({ target: { closest: () => anchor }, button: 0, preventDefault() {} })); },
    cancel() { for (const callback of listeners.get('touchstart') || []) callback(); },
  };
}

test('section preparation starts before motion initialization and before anchor target geometry', async () => {
  const page = await fixture();
  assert.ok(page.order.indexOf('sections') !== -1 && page.order.indexOf('sections') < page.order.indexOf('motion'));
  page.geometry.length = 0; page.click();
  assert.equal(page.geometry[0], 'prepare:sources');
  assert.ok(page.geometry.indexOf('sources') > 0);
  await page.drain();
});

test('late section preparation cannot restart an anchor cancelled by the user', async () => {
  const page = await fixture(); page.click(); page.cancel();
  page.window.scrollY = 333; page.retargets.length = 0;
  assert.equal(typeof page.NP.sections.callback, 'function');
  page.NP.sections.callback(); await page.drain();
  assert.deepEqual(page.retargets, []);
  assert.equal(page.window.scrollY, 333);
});
