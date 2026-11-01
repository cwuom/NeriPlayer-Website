import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
function source(name) {
  try { return readFileSync(new URL('assets/js/' + name + '.js', root), 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return ''; }
}

function fixture({ marker = 'layout-v1', widths, supported = true, intrinsic = true, io = true, fallback = false, printing = false, cache, storageError = false } = {}) {
  let now = 0, nextTimer = 0, printListener;
  const timers = new Map(), listeners = new Map(), observers = [], resizeObservers = [], mutations = [], writes = [], removed = [];
  const attrs = new Map(marker === null ? [] : [['data-section-rendering', marker]]), classes = new Set(fallback ? ['np-fallback'] : []);
  if (widths !== undefined) attrs.set('data-section-widths', widths);
  const styles = new Map(), storage = new Map(cache === undefined ? [] : [['np-section-layout', typeof cache === 'string' ? cache : JSON.stringify(cache)]]);
  let storageReads = 0;
  const documentElement = { lang: 'zh-CN', getAttribute: key => attrs.get(key) ?? null, setAttribute: (key, value) => attrs.set(key, value), hasAttribute: key => attrs.has(key), classList: { contains: name => classes.has(name) } };
  const section = id => {
    const attributes = new Map([['data-render-size', '']]);
    const node = { id, nodeType: 1, classList: { contains: name => name === 'station' }, hasAttribute: key => attributes.has(key), getAttribute: key => attributes.get(key) ?? null, setAttribute: (key, value) => attributes.set(key, value), removeAttribute: key => attributes.delete(key), closest: () => node, getBoundingClientRect() { throw new Error('section preparation must not read geometry'); } };
    return node;
  };
  const sections = ['themes', 'lyrics', 'play', 'download', 'faq'].map(section);
  const on = (type, callback) => listeners.set(type, [...listeners.get(type) || [], callback]);
  const setTimeout = (callback, delay = 0) => { timers.set(++nextTimer, { callback, due: now + delay }); return nextTimer; };
  const clearTimeout = id => timers.delete(id);
  const window = {
    NP: {}, innerWidth: 390, innerHeight: 844, CSS: { supports: property => property === 'content-visibility' ? supported : intrinsic },
    localStorage: {
      getItem(key) { storageReads++; if (storageError) throw new Error('storage unavailable'); return storage.get(key) ?? null; },
      setItem(key, value) { if (storageError) throw new Error('storage unavailable'); writes.push([key, value]); storage.set(key, value); },
      removeItem(key) { if (storageError) throw new Error('storage unavailable'); removed.push(key); storage.delete(key); },
    },
    addEventListener: on, removeEventListener(type, callback) { listeners.set(type, (listeners.get(type) || []).filter(listener => listener !== callback)); }, matchMedia: () => ({ matches: printing, addEventListener(_type, callback) { printListener = callback; }, addListener(callback) { printListener = callback; } }),
    requestAnimationFrame: callback => setTimeout(callback, 16), setTimeout, clearTimeout,
  };
  const document = {
    documentElement, querySelectorAll: () => sections,
    getElementById: id => styles.get(id) || sections.find(section => section.id === id) || null,
    createElement: () => ({ id: '', textContent: '', remove() { if (styles.get(this.id) === this) styles.delete(this.id); } }),
    head: { appendChild(style) { styles.set(style.id, style); } },
  };
  if (io) window.IntersectionObserver = class {
    constructor(callback, options) { this.callback = callback; this.options = options; this.targets = new Set(); observers.push(this); }
    observe(target) { this.targets.add(target); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
  };
  window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.targets = new Set(); resizeObservers.push(this); }
    observe(target) { this.targets.add(target); }
    disconnect() { this.targets.clear(); }
  };
  window.MutationObserver = class {
    constructor(callback) { this.callback = callback; mutations.push(this); }
    observe() {}
    disconnect() {}
  };
  const context = { window, document, setTimeout, clearTimeout, requestAnimationFrame: window.requestAnimationFrame, JSON, Object, WeakSet, WeakMap, isFinite, console };
  return {
    window, document, sections, styles, observers, resizeObservers, writes, removed, storage,
    run(name) { vm.runInNewContext(source(name), context, { filename: name + '.js' }); },
    runtime() { this.run('section-rendering'); assert.ok(window.NP.sections, 'the section preparation API must exist'); return window.NP.sections; },
    listenerCount(type) { return (listeners.get(type) || []).length; },
    get reads() { return storageReads; },
    advance(ms = 1000) {
      const end = now + ms; let turns = 0;
      while (true) {
        const next = [...timers].filter(([, job]) => job.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
        if (!next) break;
        assert.ok(++turns < 100, 'section observers must not loop');
        timers.delete(next[0]); now = next[1].due; next[1].callback();
      }
      now = end;
    },
    dispatch(type, event = {}) { for (const callback of listeners.get(type) || []) callback(event); },
    print(matches) { printing = matches; printListener?.({ matches }); },
    fallback() { classes.add('np-fallback'); for (const observer of mutations) observer.callback([{ target: documentElement, attributeName: 'class' }]); },
    resize(entries) { for (const observer of resizeObservers) observer.callback(entries.map(([target, height]) => ({ target, contentRect: { height } }))); },
  };
}

function saved(overrides = {}) {
  return { version: 'layout-v1', lang: 'zh-CN', width: 390, height: 844, heights: { themes: 1234.5, faq: 600 }, ...overrides };
}

test('valid matching cache seeds section heights before body markup or geometry exists', () => {
  const page = fixture({ cache: saved() });
  page.run('section-seed');
  const style = page.styles.get('np-section-cache');
  assert.ok(style, 'a matching validated cache must provide early intrinsic sizes');
  assert.match(style.textContent, /#themes[^{}]*\{--section-cache-height:1234\.5px\}/);
  assert.match(style.textContent, /#faq[^{}]*\{--section-cache-height:600px\}/);
  assert.equal(page.window.NP.sectionSeed.heights.themes, 1234.5);
});

test('old HTML skips cache reads and head seeding', () => {
  const page = fixture({ marker: null, widths: '320,390,800', cache: saved() });
  page.run('section-seed');
  assert.equal(page.reads, 0);
  assert.equal(page.styles.size, 0);
  assert.equal(page.window.NP.sectionSeed, undefined);
});

test('validated width metadata seeds the current model before any cache is available', () => {
  for (const options of [{}, { cache: 'broken JSON' }, { storageError: true }]) {
    const page = fixture({ widths: '320,390,800,1440', ...options });
    assert.doesNotThrow(() => page.run('section-seed'));
    const style = page.styles.get('np-section-initial');
    assert.ok(style, 'the default estimate must not depend on a usable cache');
    assert.equal(style.textContent, 'html[data-section-rendering="layout-v1"] .station[data-render-size]{--section-visibility:auto;--sh:var(--sh1)}');
    assert.equal(page.window.NP.sectionSeed, undefined);
  }
});

test('initial segment selection matches full CSS media boundaries and clamps the outer segments', () => {
  for (const [width, segment] of [[200, 0], [320, 0], [389, 0], [390, 1], [799.9, 1], [800, 2], [1440, 2], [2000, 2]]) {
    const page = fixture({ widths: '320,390,800,1440' });
    page.window.innerWidth = width;
    page.run('section-seed');
    assert.match(page.styles.get('np-section-initial')?.textContent || '', new RegExp('--sh:var\\(--sh' + segment + '\\)'));
  }
});

test('before full CSS arrives viewport changes update the existing initial style and stop after runtime cleanup', () => {
  const page = fixture({ widths: '320,390,800,1440', cache: saved() });
  page.run('section-seed');
  const style = page.styles.get('np-section-initial');
  page.dispatch('resize');
  assert.ok(page.styles.has('np-section-cache'), 'a matching cache remains valid');
  page.window.innerWidth = 1440; page.window.innerHeight = 900;
  page.dispatch('resize');
  assert.equal(page.styles.get('np-section-initial'), style, 'resizing must reuse the same style node');
  assert.match(style.textContent, /--sh:var\(--sh2\)/);
  assert.equal(page.listenerCount('resize'), 1);
  assert.equal(page.styles.has('np-section-cache'), false, 'cached dimensions for a different viewport must not override the new default');
  assert.equal(page.window.NP.sectionSeed, null);
  const api = page.runtime(); api.init();
  assert.equal(page.styles.has('np-section-initial'), false);
  assert.equal(page.listenerCount('resize'), 1, 'only the permanent runtime resize listener remains');
  assert.equal(typeof page.window.NP.clearSectionInitial, 'undefined');
  page.window.innerWidth = 390; page.window.innerHeight = 844;
  page.dispatch('resize');
  assert.equal(page.styles.has('np-section-initial'), false, 'a cleared temporary style must not be recreated');
});

test('repeated head seeding replaces its temporary listener and invalid metadata clears it', () => {
  const page = fixture({ widths: '320,390,800' });
  page.run('section-seed');
  const previousCleanup = page.window.NP.clearSectionInitial;
  assert.equal(typeof previousCleanup, 'function');
  page.run('section-seed');
  assert.equal(page.listenerCount('resize'), 1);
  const style = page.styles.get('np-section-initial');
  previousCleanup();
  assert.equal(page.styles.get('np-section-initial'), style, 'an old cleanup cannot remove a newer seed');
  assert.equal(page.listenerCount('resize'), 1);
  page.document.documentElement.setAttribute('data-section-widths', 'invalid');
  page.run('section-seed');
  assert.equal(page.listenerCount('resize'), 0);
  assert.equal(page.styles.has('np-section-initial'), false);
});

test('legacy runtime removal cannot cause the head resize listener to recreate the temporary style', () => {
  const page = fixture({ widths: '320,390,800' });
  page.run('section-seed');
  page.styles.get('np-section-initial').remove();
  page.window.innerWidth = 1440;
  page.dispatch('resize');
  assert.equal(page.styles.has('np-section-initial'), false);
  assert.equal(page.listenerCount('resize'), 0);
});

test('invalid width metadata preserves the cache-only path without injecting CSS', () => {
  const invalid = ['', '320', '320,320', '390,320', '319,390', '320,10001', '320,390.5', '320,NaN', '320,Infinity', '320,4e2', '320, 390', '320,,390', '320,390,', '320,390}body', Array.from({ length: 101 }, (_, i) => String(320 + i)).join(',')];
  for (const widths of invalid) {
    const page = fixture({ widths, cache: saved() });
    assert.doesNotThrow(() => page.run('section-seed'));
    assert.equal(page.styles.has('np-section-initial'), false, widths);
    assert.ok(page.styles.has('np-section-cache'), 'invalid width metadata must not discard a valid cache');
  }
  const page = fixture({ marker: 'unsafe"version', widths: '320,390' });
  page.run('section-seed');
  assert.equal(page.styles.size, 0, 'the model version must never inject arbitrary CSS');
});

test('runtime startup removes only the temporary default style and retains matching cached sizes', () => {
  const page = fixture({ widths: '320,390,800', cache: saved() });
  page.run('section-seed');
  assert.ok(page.styles.has('np-section-initial'));
  assert.ok(page.styles.has('np-section-cache'));
  const api = page.runtime();
  assert.ok(page.styles.has('np-section-initial'), 'the default is needed until full-CSS startup');
  api.prepare(page.sections[0]);
  assert.ok(page.styles.has('np-section-initial'), 'preparing one section must not disable defaults for the others');
  api.init();
  assert.equal(page.styles.has('np-section-initial'), false);
  assert.ok(page.styles.has('np-section-cache'));
  assert.equal(page.window.NP.sectionSeed.heights.themes, 1234.5);
});

test('eager startup, printing and fallback remove the temporary default style', () => {
  for (const options of [{ supported: false }, { intrinsic: false }, { io: false }, { fallback: true }, { printing: true }]) {
    const page = fixture({ widths: '320,390,800', ...options });
    page.run('section-seed');
    assert.ok(page.styles.has('np-section-initial'));
    page.runtime().init();
    assert.equal(page.styles.has('np-section-initial'), false, JSON.stringify(options));
    assert.equal(page.listenerCount('resize'), 0, 'eager-only startup must not leave the temporary listener');
  }
  for (const trigger of ['print', 'fallback']) {
    const page = fixture({ widths: '320,390,800' });
    page.runtime().init();
    page.run('section-seed');
    assert.ok(page.styles.has('np-section-initial'));
    if (trigger === 'print') page.print(true); else page.fallback();
    assert.equal(page.styles.has('np-section-initial'), false, trigger);
    assert.equal(page.listenerCount('resize'), 1, 'only the existing runtime listener remains');
  }
});

for (const cache of ['broken JSON', saved({ version: 'old' }), saved({ lang: 'en' }), saved({ width: 391 }), saved({ height: 845 }), saved({ heights: [] }), saved({ heights: { themes: -1 } }), saved({ heights: { themes: null } }), saved({ heights: { themes: 1e10 } }), saved({ heights: { 'x}body': 100 } }), saved({ heights: { download: 100 } }), saved({ heights: { play: 100 } })]) {
  test('bad or mismatched cache fails open: ' + JSON.stringify(cache).slice(0, 100), () => {
    const page = fixture({ cache });
    assert.doesNotThrow(() => page.run('section-seed'));
    assert.equal(page.styles.size, 0);
    assert.equal(page.window.NP.sectionSeed, undefined);
  });
}

test('unavailable localStorage never interrupts head or runtime startup', () => {
  const page = fixture({ storageError: true });
  assert.doesNotThrow(() => page.run('section-seed'));
  const api = page.runtime();
  assert.doesNotThrow(() => { api.init(); api.prepare(page.sections[0]); page.resize([[page.sections[0], 1234]]); page.advance(); page.dispatch('pagehide'); });
});

test('preparation is permanent and synchronous, while notifications are asynchronous and deduplicated', () => {
  const page = fixture(), api = page.runtime(), section = page.sections[0], child = { closest: () => section };
  const notifications = [];
  api.onPrepare(target => notifications.push(target.id));
  api.init();
  assert.equal(api.enabled, true);
  assert.equal(api.isPrepared(child), false);
  api.prepare(child);
  assert.equal(section.hasAttribute('data-render-ready'), true);
  assert.equal(api.isPrepared(child), true);
  assert.deepEqual(notifications, []);
  api.prepare(section);
  page.advance(1);
  assert.deepEqual(notifications, ['themes']);
  assert.equal(page.observers[0].targets.has(section), false);
  api.prepare(section);
  page.advance();
  assert.deepEqual(notifications, ['themes']);
});

test('near-viewport preparation excludes play/download and unobserves each prepared section', () => {
  const page = fixture(), api = page.runtime();
  api.init();
  const observer = page.observers[0];
  assert.equal(observer.options.rootMargin, '1600px 0px');
  assert.deepEqual([...observer.targets].map(node => node.id), ['themes', 'lyrics', 'faq']);
  observer.callback([{ target: page.sections[1], isIntersecting: false }, { target: page.sections[0], isIntersecting: true }]);
  assert.equal(api.isPrepared(page.sections[0]), true);
  assert.equal(api.isPrepared(page.sections[1]), false);
  assert.equal(api.isPrepared(page.sections[2]), true);
  assert.equal(api.isPrepared(page.sections[3]), true);
  assert.equal(observer.targets.size, 2);
  api.init();
  assert.equal(page.observers.length, 1, 'repeated startup must not add observers');
});

for (const options of [{ marker: null }, { supported: false }, { intrinsic: false }, { io: false }, { fallback: true }, { printing: true }]) {
  test('unsupported or eager-only startup renders all sections normally: ' + JSON.stringify(options), () => {
    const page = fixture(options), api = page.runtime();
    api.init();
    assert.ok(page.sections.every(node => api.isPrepared(node)));
    assert.ok(page.sections.filter(node => !['play', 'download'].includes(node.id)).every(node => node.hasAttribute('data-render-ready')));
  });
}

test('printing and the global startup fallback reveal remaining sections permanently', () => {
  for (const trigger of ['print', 'fallback']) {
    const page = fixture(), api = page.runtime();
    api.init();
    if (trigger === 'print') page.print(true); else page.fallback();
    assert.ok(page.sections.every(node => api.isPrepared(node)));
    assert.equal(page.observers[0].targets.size, 0);
    if (trigger === 'print') page.print(false);
    assert.ok(page.sections.every(node => api.isPrepared(node)));
  }
});

test('prepared content-box heights track font/FAQ changes and debounce storage writes', () => {
  const page = fixture(), api = page.runtime();
  api.init(); api.prepare(page.sections[0]);
  page.resize([[page.sections[0], 1200.125], [page.sections[1], 999], [page.sections[2], 777]]);
  page.advance(100);
  assert.equal(page.writes.length, 0);
  page.resize([[page.sections[0], 1450.75]]);
  page.advance();
  assert.equal(page.writes.length, 1);
  const cache = JSON.parse(page.writes[0][1]);
  assert.deepEqual(cache, saved({ heights: { themes: 1450.75 } }));
  page.resize([[page.sections[0], 1450.75]]); page.advance();
  assert.equal(page.writes.length, 1, 'unchanged sizes must not rewrite storage');
  api.prepare(page.sections[4]); page.resize([[page.sections[4], 800]]);
  page.dispatch('pagehide');
  assert.equal(page.writes.length, 2, 'pagehide flushes pending measured sizes');
  assert.equal(JSON.parse(page.writes[1][1]).heights.faq, 800);
});

test('resize clears seeded estimates and never persists old-size observations under new viewport metadata', () => {
  const page = fixture({ cache: saved() });
  page.run('section-seed'); const api = page.runtime(); api.init(); api.prepare(page.sections[0]);
  page.resize([[page.sections[0], 1234.5]]);
  page.window.innerWidth = 844; page.window.innerHeight = 390;
  page.dispatch('resize');
  assert.equal(page.styles.size, 0);
  assert.equal(api.isPrepared(page.sections[0]), true);
  assert.equal(api.isPrepared(page.sections[1]), false);
  page.resize([[page.sections[0], 1234.5]]);
  page.dispatch('pagehide');
  assert.equal(page.writes.length, 0, 'stale queued observations cannot be assigned to the new viewport');
  page.advance(16);
  page.resize([[page.sections[0], 700.25]]); page.advance();
  const cache = JSON.parse(page.writes.at(-1)[1]);
  assert.equal(cache.width, 844); assert.equal(cache.height, 390);
  assert.deepEqual(cache.heights, { themes: 700.25 });
});

test('a viewport change between head seeding and deferred startup discards the injected old estimates', () => {
  const page = fixture({ cache: saved() }); page.run('section-seed');
  page.window.innerWidth = 844; page.window.innerHeight = 390;
  const api = page.runtime(); api.init();
  assert.equal(page.styles.size, 0);
  assert.equal(page.window.NP.sectionSeed, null);
  api.prepare(page.sections[0]); page.resize([[page.sections[0], 700]]); page.advance();
  const cache = JSON.parse(page.writes.at(-1)[1]);
  assert.equal(cache.width, 844); assert.equal(cache.height, 390);
});

test('a viewport change after helper evaluation is checked at initialization before cached sizes are reused', () => {
  const page = fixture({ cache: saved() }); page.run('section-seed');
  const api = page.runtime();
  page.window.innerWidth = 844; page.window.innerHeight = 390;
  api.init();
  assert.equal(page.styles.has('np-section-cache'), false);
  assert.equal(page.window.NP.sectionSeed, null);
  api.prepare(page.sections[0]); page.resize([[page.sections[0], 700]]); page.advance();
  const cache = JSON.parse(page.writes.at(-1)[1]);
  assert.equal(cache.width, 844); assert.equal(cache.height, 390);
});

test('helper evaluation defers viewport getters until initialization actually needs them', () => {
  const page = fixture(); let widthReads = 0, heightReads = 0;
  Object.defineProperty(page.window, 'innerWidth', { get() { widthReads++; return 390; } });
  Object.defineProperty(page.window, 'innerHeight', { get() { heightReads++; return 844; } });
  const api = page.runtime();
  assert.equal(widthReads, 0);
  assert.equal(heightReads, 0);
  api.init();
  assert.equal(widthReads, 1);
  assert.equal(heightReads, 1);
});

test('history restoration in a resized viewport clears old cache CSS without hiding prepared content again', () => {
  const page = fixture({ cache: saved() }); page.run('section-seed');
  const api = page.runtime(); api.init(); api.prepare(page.sections[0]);
  page.window.innerWidth = 800; page.window.innerHeight = 600;
  page.dispatch('pageshow', { persisted: true });
  assert.equal(page.styles.size, 0);
  assert.equal(api.isPrepared(page.sections[0]), true);
});

test('invalid observer heights are ignored and print layout is never cached as screen layout', () => {
  const page = fixture(), api = page.runtime(); api.init(); api.prepare(page.sections[0]);
  page.resize([[page.sections[0], NaN], [page.sections[0], 0], [page.sections[0], -2]]); page.advance();
  assert.equal(page.writes.length, 0);
  page.print(true); page.resize([[page.sections[0], 2000]]); page.advance();
  assert.equal(page.writes.length, 0);
  page.print(false); page.resize([[page.sections[0], 1200]]); page.advance();
  assert.equal(JSON.parse(page.writes.at(-1)[1]).heights.themes, 1200);
});
