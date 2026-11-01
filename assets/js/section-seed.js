(function () {
  'use strict';

  var root = document.documentElement;
  var version = root.getAttribute('data-section-rendering');
  if (!version || !/^[A-Za-z0-9._-]{1,64}$/.test(version)) return;
  try {
    var raw = window.localStorage.getItem('np-section-layout');
    if (!raw || raw.length > 30000) return;
    var cached = JSON.parse(raw);
    if (!cached || cached.version !== version || cached.lang !== root.lang || cached.width !== window.innerWidth || cached.height !== window.innerHeight) return;
    var sizes = cached.heights;
    if (!sizes || typeof sizes !== 'object' || Array.isArray(sizes)) return;
    var ids = Object.keys(sizes);
    if (!ids.length || ids.length > 100) return;
    var heights = Object.create(null);
    var rules = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var height = sizes[id];
      if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || id === 'play' || id === 'download' || typeof height !== 'number' || !isFinite(height) || height <= 0 || height > 1000000) return;
      heights[id] = height;
      rules.push('html[data-section-rendering] .station[data-render-size]#' + id + '{--section-cache-height:' + height + 'px}');
    }
    var style = document.getElementById('np-section-cache') || document.createElement('style');
    style.id = 'np-section-cache';
    style.textContent = rules.join('');
    if (!document.getElementById(style.id)) document.head.appendChild(style);
    var NP = window.NP = window.NP || {};
    NP.sectionSeed = { version: version, lang: root.lang, width: cached.width, height: cached.height, heights: heights };
  } catch (error) { /* 缓存不可用时仍使用页面自带的尺寸 */ }
})();
