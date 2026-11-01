(function () {
  'use strict';

  var NP = window.NP = window.NP || {};
  var root = document.documentElement;
  var version = root.getAttribute('data-section-rendering');
  var supported = false;
  try { supported = !!(version && window.CSS && window.CSS.supports('content-visibility', 'auto') && window.CSS.supports('contain-intrinsic-size', 'auto 1px')); } catch (error) { /* 旧浏览器直接显示完整内容 */ }
  var selector = '.station[data-render-size]';
  var prepared = new WeakSet();
  var callbacks = [];
  var pending = [];
  var notifyTimer = 0;
  var initialized = false;
  var sections = [];
  var observer;
  var sizes;
  var printing = false;
  var width = 0;
  var height = 0;
  var heights = Object.create(null);
  var saveTimer = 0;
  var dirty = false;
  var storageAvailable = true;
  var cacheReady = true;
  var resizeFrame = 0;

  function eligible(target) {
    var section = target && target.closest && target.closest(selector);
    return section && section.id !== 'download' && section.id !== 'play' ? section : null;
  }
  function validHeight(value) { return typeof value === 'number' && isFinite(value) && value > 0 && value <= 1000000; }
  function notify() {
    notifyTimer = 0;
    var queue = pending;
    pending = [];
    queue.forEach(function (section) { callbacks.slice().forEach(function (callback) { callback(section); }); });
  }
  function prepare(target) {
    var section = eligible(target);
    if (!section || prepared.has(section)) return section;
    prepared.add(section);
    section.setAttribute('data-render-ready', '');
    if (observer) observer.unobserve(section);
    if (sizes && !printing && api.enabled) sizes.observe(section);
    pending.push(section);
    if (!notifyTimer) notifyTimer = setTimeout(notify, 0);
    return section;
  }
  function eager() {
    removeInitial();
    if (observer) observer.disconnect();
    sections.forEach(prepare);
  }
  function removeInitial() {
    if (typeof NP.clearSectionInitial === 'function') NP.clearSectionInitial();
    var style = document.getElementById('np-section-initial');
    if (style) style.remove();
  }
  function removeSeed() {
    var style = document.getElementById('np-section-cache');
    if (style) style.remove();
    NP.sectionSeed = null;
  }
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (width !== window.innerWidth || height !== window.innerHeight) { invalidate(); return; }
    if (!dirty || !cacheReady || printing || !api.enabled || !storageAvailable) return;
    dirty = false;
    try {
      window.localStorage.setItem('np-section-layout', JSON.stringify({ version: version, lang: root.lang, width: width, height: height, heights: heights }));
    } catch (error) { storageAvailable = false; }
  }
  function observePrepared() {
    resizeFrame = 0;
    cacheReady = true;
    if (!sizes || printing || !api.enabled) return;
    sections.forEach(function (section) { if (prepared.has(section)) sizes.observe(section); });
  }
  function invalidate() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    dirty = false;
    cacheReady = false;
    width = window.innerWidth;
    height = window.innerHeight;
    heights = Object.create(null);
    removeSeed();
    if (sizes) sizes.disconnect();
    try { window.localStorage.removeItem('np-section-layout'); } catch (error) { storageAvailable = false; }
    if (!resizeFrame) resizeFrame = requestAnimationFrame(observePrepared);
  }
  function resized() { if (width !== window.innerWidth || height !== window.innerHeight) invalidate(); }
  function cacheSizes(entries) {
    if (!cacheReady || printing || !api.enabled) return;
    if (width !== window.innerWidth || height !== window.innerHeight) { invalidate(); return; }
    var changed = false;
    entries.forEach(function (entry) {
      var section = eligible(entry.target);
      var value = entry.contentRect && entry.contentRect.height;
      if (!section || !prepared.has(section) || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(section.id) || !validHeight(value)) return;
      value = Math.round(value * 1000) / 1000;
      if (heights[section.id] !== undefined && Math.abs(heights[section.id] - value) < 0.01) return;
      heights[section.id] = value;
      changed = dirty = true;
    });
    if (changed && storageAvailable) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 400); }
  }
  function print(on) {
    if (printing === on) return;
    if (on) flush();
    printing = on;
    if (on) {
      if (sizes) sizes.disconnect();
      eager();
    } else observePrepared();
  }
  function fallback() {
    if (!root.classList.contains('np-fallback')) return false;
    api.enabled = false;
    clearTimeout(saveTimer);
    dirty = false;
    if (sizes) sizes.disconnect();
    eager();
    return true;
  }
  function init() {
    if (initialized) return;
    initialized = true;
    removeInitial();
    sections = Array.prototype.filter.call(document.querySelectorAll(selector), function (section) { return eligible(section) === section; });
    var media = window.matchMedia ? window.matchMedia('print') : null;
    printing = !!(media && media.matches);
    if (!api.enabled || !window.IntersectionObserver || printing || root.classList.contains('np-fallback')) {
      api.enabled = false;
      eager();
      return;
    }
    width = window.innerWidth;
    height = window.innerHeight;
    var seed = NP.sectionSeed;
    if (seed) {
      if (seed.version === version && seed.lang === root.lang && seed.width === width && seed.height === height && seed.heights) sections.forEach(function (section) {
        var value = seed.heights[section.id];
        if (validHeight(value)) heights[section.id] = value;
      });
      else removeSeed();
    }
    if (window.ResizeObserver) sizes = new window.ResizeObserver(cacheSizes);
    observer = new window.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { if (entry.isIntersecting) prepare(entry.target); });
    }, { rootMargin: '1600px 0px' });
    sections.forEach(function (section) { if (prepared.has(section)) { if (sizes) sizes.observe(section); } else observer.observe(section); });
    window.addEventListener('resize', resized);
    window.addEventListener('pageshow', resized);
    window.addEventListener('orientationchange', invalidate);
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeprint', function () { print(true); });
    window.addEventListener('afterprint', function () { print(false); });
    if (media) {
      var changed = function (event) { print(event.matches); };
      if (media.addEventListener) media.addEventListener('change', changed);
      else if (media.addListener) media.addListener(changed);
    }
    if (window.MutationObserver) new window.MutationObserver(fallback).observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  var api = NP.sections = {
    enabled: supported,
    init: init,
    prepare: prepare,
    isPrepared: function (target) { var section = eligible(target); return !api.enabled || !section || prepared.has(section); },
    onPrepare: function (callback) {
      if (typeof callback !== 'function') return function () {};
      callbacks.push(callback);
      return function () { var index = callbacks.indexOf(callback); if (index !== -1) callbacks.splice(index, 1); };
    },
  };
})();
