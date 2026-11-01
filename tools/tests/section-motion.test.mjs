import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../assets/js/motion.js', import.meta.url), 'utf8');

function fixture(legacy = false) {
  const reads = [], writes = [], tasks = [], callbacks = [], frames = [], blocked = new Set();
  function target(id) {
    const style = new Proxy({}, { set(object, key, value) { writes.push(id); object[key] = value; return true; } });
    return { id, style, matches: () => false, getBoundingClientRect() { reads.push(id); return { top: 1000, height: 100 }; } };
  }
  const parallax = [target('near-p'), target('far-p')], tilts = [target('near-t'), target('far-t')], sheets = target('sources');
  blocked.add(parallax[1]); blocked.add(tilts[1]); blocked.add(sheets);
  const index = {}, list = { style: {}, appendChild() {} }, bar = { style: {}, setAttribute() {} };
  const NP = {
    env: { reduced: true, coarse: true }, math: { clamp: value => Math.max(0, Math.min(1, value)), damp: value => value, ease: { out: value => value } },
    $: (selector, root) => selector === '#srcIndex' ? index : selector === 'ol' && root === index ? list : selector === '.src__sheets' ? sheets : null,
    $$: selector => selector === '.sheet__num--xl, .sec-stats dd' ? parallax : selector === '[data-tilt]' ? tilts : [],
    onResize() {}, addFrame: callback => frames.push(callback), scroll: { y: 0 },
  };
  if (!legacy) NP.sections = { isPrepared: target => !blocked.has(target), onPrepare: callback => callbacks.push(callback) };
  const window = { NP, innerHeight: 844, scrollY: 0, addEventListener() {} };
  const document = { readyState: 'loading', addEventListener() {}, createElement: () => bar };
  vm.runInNewContext(source, { window, document, requestAnimationFrame: callback => tasks.push(callback), setTimeout: callback => tasks.push(callback), clearTimeout() {} });
  return { NP, reads, writes, parallax, tilts, sheets, bar, callbacks, frames, blocked, drain() { let count = 0; while (tasks.length) { assert.ok(count++ < 20); tasks.shift()(); } } };
}

test('motion does not measure or update skipped section descendants before preparation', () => {
  const page = fixture(); page.NP.motion.init();
  assert.deepEqual(page.reads, ['near-p', 'near-t']);
  page.frames[0](1 / 60);
  assert.ok(!page.writes.includes('far-p'));
  assert.ok(!page.writes.includes('far-t'));
  assert.equal(page.bar.style.scale, undefined);
  assert.equal(page.callbacks.length, 1, 'newly prepared sections must schedule the original measurement path');
  page.blocked.clear(); page.callbacks[0](page.parallax[1]); page.drain();
  assert.ok(page.reads.includes('far-p') && page.reads.includes('far-t') && page.reads.includes('sources'));
  page.frames[0](1 / 60);
  assert.ok(page.writes.includes('far-p') && page.writes.includes('far-t'));
  assert.equal(typeof page.bar.style.scale, 'string');
});

test('old HTML without the sections helper retains the original complete motion measurements', () => {
  const page = fixture(true); page.NP.motion.init();
  assert.deepEqual(page.reads, ['near-p', 'far-p', 'near-t', 'far-t', 'sources']);
  page.frames[0](1 / 60);
  assert.ok(page.writes.includes('far-p') && page.writes.includes('far-t'));
});
